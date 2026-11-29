import GObject from 'gi://GObject';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {
    getServiceIconSpec,
    loadServices,
    pollAllServices,
    performServiceAction,
    performBulkAction,
} from './serviceManager.js';

const STATUS_LABELS = {
    running: 'Running',
    paused: 'Paused',
    starting: 'Starting...',
    stopping: 'Stopping...',
    'not-installed': 'Tidak terpasang',
    stopped: 'Stopped',
};

const ROW_ACTIONS = [
    {id: 'start', icon: 'media-playback-start-symbolic', cls: 'devserver-btn-start', label: 'Start'},
    {id: 'pause', icon: 'media-playback-pause-symbolic', cls: 'devserver-btn-pause', label: 'Pause'},
    {id: 'stop', icon: 'media-playback-stop-symbolic', cls: 'devserver-btn-stop', label: 'Stop'},
];

const POSITION_OPTIONS = [
    {id: 'left', label: 'Kiri'},
    {id: 'center', label: 'Tengah'},
    {id: 'right', label: 'Kanan'},
];

const DevDeckIndicator = GObject.registerClass(
class DevDeckIndicator extends PanelMenu.Button {
    _init(extension, settings) {
        super._init(0.5, 'DevDeck');

        this._extension = extension;
        this._settings = settings;
        this._cancellable = new Gio.Cancellable();
        this._decoder = new TextDecoder('utf-8');
        this._prevIdle = 0;
        this._prevTotal = 0;

        this._services = loadServices(this._settings);
        this._statusMap = new Map();
        this._busyIds = new Set();
        this._bulkBusy = false;
        this._polling = false;
        this._destroyed = false;
        this._lastTopBarKey = null;
        this._rowWidgets = new Map();

        this._topBox = new St.BoxLayout({
            style_class: 'devserver-panel-box',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this._topBox);

        this._buildMenu();
        this._connectSignals();

        this._rebuildServiceRows();
        this._updateTopBar();
        this._updatePositionButtons();
        this._updateSysmonVisibility();
        this._refreshStatuses();
        this._restartTimer();
    }

    _connectSignals() {
        const handlers = {
            'services-json': () => {
                this._services = loadServices(this._settings);
                this._lastTopBarKey = null;
                this._rebuildServiceRows();
                this._updateTopBar();
                this._refreshStatuses();
            },
            'hide-uninstalled': () => this._rebuildServiceRows(),
            'topbar-display-mode': () => {
                this._lastTopBarKey = null;
                this._updateTopBar();
            },
            'show-paused-in-topbar': () => {
                this._lastTopBarKey = null;
                this._updateTopBar();
            },
            'show-sysmon-footer': () => this._updateSysmonVisibility(),
            'panel-position': () => this._updatePositionButtons(),
            'refresh-interval': () => this._restartTimer(),
        };

        this._settingsSignals = Object.entries(handlers).map(([key, fn]) =>
            this._settings.connect(`changed::${key}`, () => {
                if (!this._destroyed)
                    fn();
            })
        );

        this._menuOpenSigId = this.menu.connect('open-state-changed', (_menu, isOpen) => {
            if (isOpen && !this._destroyed) {
                this._refreshStatuses();
                if (this._settings.get_boolean('show-sysmon-footer'))
                    this._updateSysmon();
            }
        });
    }

    _addStaticItem(child, styleClass) {
        const item = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: styleClass,
        });
        item.add_child(child);
        this.menu.addMenuItem(item);
        return item;
    }

    _buildMenu() {
        // Header
        const headerBox = new St.BoxLayout({
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'devserver-header-box',
        });
        const titleCol = new St.BoxLayout({vertical: true, x_expand: true});
        titleCol.add_child(new St.Label({text: 'DevDeck', style_class: 'devserver-title'}));
        this._summaryLabel = new St.Label({text: 'Memeriksa status...', style_class: 'devserver-summary'});
        titleCol.add_child(this._summaryLabel);

        const refreshBtn = new St.Button({
            child: new St.Icon({icon_name: 'view-refresh-symbolic', icon_size: 14}),
            style_class: 'devserver-icon-btn',
            can_focus: true,
            accessible_name: 'Refresh status',
            y_align: Clutter.ActorAlign.CENTER,
        });
        refreshBtn.connect('clicked', () => this._refreshStatuses());

        headerBox.add_child(titleCol);
        headerBox.add_child(refreshBtn);
        this._addStaticItem(headerBox, 'devserver-header-item');
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Scrollable services list
        const listSection = new PopupMenu.PopupMenuSection();
        const scrollView = new St.ScrollView({
            style_class: 'devserver-scrollview',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            overlay_scrollbars: true,
            x_expand: true,
        });
        this._servicesBox = new St.BoxLayout({
            vertical: true,
            style_class: 'devserver-services-box',
            x_expand: true,
        });
        scrollView.set_child(this._servicesBox);
        listSection.box.add_child(scrollView);
        this.menu.addMenuItem(listSection);
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Bulk actions bar
        const bulkBox = new St.BoxLayout({x_expand: true, style_class: 'devserver-bulk-box'});
        this._bulkButtons = {};
        for (const act of ROW_ACTIONS) {
            const btn = this._createPillButton(act.icon, `${act.label} All`, act.cls);
            btn.connect('clicked', () => this._handleBulkAction(act.id));
            this._bulkButtons[act.id] = btn;
            bulkBox.add_child(btn);
        }
        this._addStaticItem(bulkBox, 'devserver-bulk-item');

        // Optional compact CPU/RAM footer
        this._sysmonSep = new PopupMenu.PopupSeparatorMenuItem();
        this.menu.addMenuItem(this._sysmonSep);
        this._sysmonLabel = new St.Label({
            text: 'CPU --%  ·  RAM -- / -- GB',
            style_class: 'devserver-sysmon-label',
            x_expand: true,
        });
        this._sysmonItem = this._addStaticItem(this._sysmonLabel, 'devserver-sysmon-item');
        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Quick Top Bar Position Switcher
        const posBox = new St.BoxLayout({
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'devserver-pos-box',
        });
        posBox.add_child(new St.Label({
            text: 'Posisi:',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'devserver-pos-label',
        }));

        this._posButtons = {};
        const segBox = new St.BoxLayout({x_expand: true, style_class: 'devserver-pos-group'});
        for (const opt of POSITION_OPTIONS) {
            const btn = new St.Button({
                label: opt.label,
                style_class: 'devserver-pos-btn',
                x_expand: true,
                can_focus: true,
            });
            btn.connect('clicked', () => {
                this.menu.close();
                if (this._settings.get_string('panel-position') !== opt.id)
                    this._settings.set_string('panel-position', opt.id);
            });
            this._posButtons[opt.id] = btn;
            segBox.add_child(btn);
        }
        posBox.add_child(segBox);
        this._addStaticItem(posBox, 'devserver-pos-item');

        const prefsItem = new PopupMenu.PopupImageMenuItem('Pengaturan Server & Posisi...', 'preferences-system-symbolic');
        prefsItem.connect('activate', () => {
            this.menu.close();
            this._extension.openPreferences();
        });
        this.menu.addMenuItem(prefsItem);
    }

    _createPillButton(iconName, text, actionClass) {
        const box = new St.BoxLayout({
            y_align: Clutter.ActorAlign.CENTER,
            x_align: Clutter.ActorAlign.CENTER,
            style_class: 'devserver-pill-content',
        });
        box.add_child(new St.Icon({icon_name: iconName, icon_size: 12}));
        box.add_child(new St.Label({text, y_align: Clutter.ActorAlign.CENTER}));
        return new St.Button({
            child: box,
            x_expand: true,
            can_focus: true,
            style_class: `devserver-bulk-btn ${actionClass}`,
        });
    }

    _getVisibleServices() {
        const hideUninstalled = this._settings.get_boolean('hide-uninstalled');
        return this._services.filter(svc =>
            svc.enabled && !(hideUninstalled && this._statusMap.get(svc.id) === 'not-installed')
        );
    }

    _createServiceIconActor(svc, variant, stateClass) {
        const spec = getServiceIconSpec(this._extension.path, svc);
        if (spec.kind === 'initials') {
            const variantClass = variant === 'topbar'
                ? 'devserver-initial-badge devserver-initial-topbar'
                : 'devserver-row-icon devserver-initial-badge devserver-initial-row';
            return {
                actor: new St.Label({
                    text: spec.text,
                    style_class: `${variantClass} ${stateClass}`,
                    y_align: Clutter.ActorAlign.CENTER,
                }),
                isInitials: true,
            };
        }

        const baseClass = variant === 'topbar' ? 'system-status-icon' : 'devserver-row-icon';
        return {
            actor: new St.Icon({
                gicon: spec.gicon,
                icon_size: variant === 'topbar' ? 16 : 18,
                style_class: `${baseClass} ${stateClass}`,
                y_align: Clutter.ActorAlign.CENTER,
            }),
            isInitials: false,
        };
    }

    _rebuildServiceRows() {
        this._servicesBox.destroy_all_children();
        this._rowWidgets.clear();

        const visible = this._getVisibleServices();
        if (visible.length === 0) {
            this._servicesBox.add_child(new St.Label({
                text: 'Tidak ada service aktif terdeteksi.\nTambahkan atau atur di Pengaturan.',
                style_class: 'devserver-empty-label',
                x_expand: true,
            }));
            this._updateBulkButtons();
            return;
        }

        for (const svc of visible) {
            const row = new St.BoxLayout({
                style_class: 'devserver-row',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            });

            const dot = new St.Widget({
                style_class: 'devserver-status-dot devserver-dot-stopped',
                y_align: Clutter.ActorAlign.CENTER,
            });
            const {actor: icon, isInitials} = this._createServiceIconActor(svc, 'row', 'devserver-icon-stopped');

            const infoCol = new St.BoxLayout({
                vertical: true,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style_class: 'devserver-row-info',
            });
            infoCol.add_child(new St.Label({text: svc.name, style_class: 'devserver-row-name'}));
            const statusLabel = new St.Label({text: 'Checking...', style_class: 'devserver-row-status'});
            infoCol.add_child(statusLabel);

            const controls = new St.BoxLayout({style_class: 'devserver-controls', y_align: Clutter.ActorAlign.CENTER});
            const buttons = {};
            for (const act of ROW_ACTIONS) {
                const btn = new St.Button({
                    child: new St.Icon({icon_name: act.icon, icon_size: 13}),
                    style_class: `devserver-action-btn ${act.cls}`,
                    can_focus: true,
                    accessible_name: `${act.label} ${svc.name}`,
                });
                btn.connect('clicked', () => this._handleServiceAction(svc, act.id));
                buttons[act.id] = btn;
                controls.add_child(btn);
            }

            row.add_child(dot);
            row.add_child(icon);
            row.add_child(infoCol);
            row.add_child(controls);

            this._servicesBox.add_child(row);
            this._rowWidgets.set(svc.id, {dot, icon, isInitials, statusLabel, buttons});
        }

        this._syncRowStates();
    }

    _syncRowStates() {
        const visible = this._getVisibleServices();
        if (visible.length !== this._rowWidgets.size || visible.some(s => !this._rowWidgets.has(s.id))) {
            this._rebuildServiceRows();
            return;
        }

        let runningCount = 0;
        let pausedCount = 0;

        for (const svc of visible) {
            const w = this._rowWidgets.get(svc.id);
            const state = this._statusMap.get(svc.id) || 'stopped';
            const isBusy = this._bulkBusy || this._busyIds.has(svc.id);

            if (state === 'running')
                runningCount++;
            else if (state === 'paused')
                pausedCount++;

            w.dot.style_class = `devserver-status-dot devserver-dot-${state}`;
            const badgeCls = w.isInitials ? ' devserver-initial-badge devserver-initial-row' : '';
            w.icon.style_class = `devserver-row-icon${badgeCls} devserver-icon-${state}`;

            w.statusLabel.set_text(isBusy ? 'Memproses...' : (STATUS_LABELS[state] || 'Stopped'));
            w.statusLabel.style_class = `devserver-row-status devserver-text-${isBusy ? 'busy' : state}`;

            this._setButtonEnabled(w.buttons.start, !isBusy && (state === 'stopped' || state === 'paused'));
            this._setButtonEnabled(w.buttons.pause, !isBusy && (state === 'running' || state === 'paused'));
            this._setButtonEnabled(w.buttons.stop, !isBusy && (state === 'running' || state === 'paused'));

            if (state === 'paused')
                w.buttons.pause.add_style_class_name('devserver-btn-paused-active');
            else
                w.buttons.pause.remove_style_class_name('devserver-btn-paused-active');
        }

        const parts = [];
        if (runningCount > 0)
            parts.push(`${runningCount} Running`);
        if (pausedCount > 0)
            parts.push(`${pausedCount} Paused`);
        this._summaryLabel.set_text(parts.length > 0 ? parts.join(' · ') : 'Semua server berhenti');

        this._updateBulkButtons();
    }

    _setButtonEnabled(btn, enabled) {
        btn.reactive = enabled;
        btn.can_focus = enabled;
        if (enabled)
            btn.remove_style_class_name('devserver-btn-disabled');
        else
            btn.add_style_class_name('devserver-btn-disabled');
    }

    _updateBulkButtons() {
        const states = this._getVisibleServices()
            .map(s => this._statusMap.get(s.id))
            .filter(st => st && st !== 'not-installed');

        this._setButtonEnabled(this._bulkButtons.start, !this._bulkBusy && states.some(st => st === 'stopped' || st === 'paused'));
        this._setButtonEnabled(this._bulkButtons.pause, !this._bulkBusy && states.some(st => st === 'running'));
        this._setButtonEnabled(this._bulkButtons.stop, !this._bulkBusy && states.some(st => st === 'running' || st === 'paused'));
    }

    _updateTopBar() {
        const displayMode = this._settings.get_string('topbar-display-mode');
        const showPaused = this._settings.get_boolean('show-paused-in-topbar');

        const activeItems = [];
        for (const svc of this._services) {
            if (!svc.enabled)
                continue;
            const state = this._statusMap.get(svc.id);
            if (state === 'running' || (showPaused && state === 'paused'))
                activeItems.push({svc, state});
        }

        const key = `${displayMode}|${showPaused}|` +
            activeItems.map(a => `${a.svc.id}:${a.svc.icon}:${a.svc.customIcon}:${a.svc.name}:${a.state}`).join(',');
        if (key === this._lastTopBarKey)
            return;
        this._lastTopBarKey = key;

        this._topBox.destroy_all_children();

        if (activeItems.length === 0) {
            const {gicon} = getServiceIconSpec(this._extension.path, {icon: 'server'});
            this._topBox.add_child(new St.Icon({
                gicon,
                icon_size: 16,
                style_class: 'system-status-icon devserver-topbar-icon-idle',
                y_align: Clutter.ActorAlign.CENTER,
            }));
            if (displayMode === 'icons-names') {
                this._topBox.add_child(new St.Label({
                    text: 'Idle',
                    style_class: 'devserver-topbar-name devserver-topbar-idle-text',
                    y_align: Clutter.ActorAlign.CENTER,
                }));
            }
            return;
        }

        for (const {svc, state} of activeItems) {
            const chip = new St.BoxLayout({
                style_class: 'devserver-topbar-chip',
                y_align: Clutter.ActorAlign.CENTER,
            });
            const {actor} = this._createServiceIconActor(svc, 'topbar', `devserver-topbar-icon-${state}`);
            chip.add_child(actor);

            if (displayMode === 'icons-names') {
                chip.add_child(new St.Label({
                    text: svc.name,
                    style_class: 'devserver-topbar-name',
                    y_align: Clutter.ActorAlign.CENTER,
                }));
            }
            this._topBox.add_child(chip);
        }

        if (displayMode === 'icons-count') {
            this._topBox.add_child(new St.Label({
                text: String(activeItems.length),
                style_class: 'devserver-topbar-count',
                y_align: Clutter.ActorAlign.CENTER,
            }));
        }
    }

    _updatePositionButtons() {
        const current = this._settings.get_string('panel-position');
        for (const [id, btn] of Object.entries(this._posButtons)) {
            if (id === current)
                btn.add_style_class_name('devserver-pos-btn-active');
            else
                btn.remove_style_class_name('devserver-pos-btn-active');
        }
    }

    _updateSysmonVisibility() {
        const visible = this._settings.get_boolean('show-sysmon-footer');
        this._sysmonSep.visible = visible;
        this._sysmonItem.visible = visible;
        if (visible)
            this._updateSysmon();
    }

    async _refreshStatuses() {
        if (this._polling || this._destroyed)
            return false;
        this._polling = true;
        try {
            const latest = await pollAllServices(this._services, this._cancellable);
            if (this._destroyed)
                return false;
            this._statusMap = latest;
            this._syncRowStates();
            this._updateTopBar();
            return true;
        } catch (e) {
            if (!this._destroyed)
                console.error(`[DevDeck] Poll error: ${e.message}`);
            return false;
        } finally {
            this._polling = false;
        }
    }

    async _handleServiceAction(svc, action) {
        if (this._destroyed || this._bulkBusy || this._busyIds.has(svc.id))
            return;

        const state = this._statusMap.get(svc.id) || 'stopped';
        this._busyIds.add(svc.id);
        this._syncRowStates();

        try {
            const res = await performServiceAction(svc, action, state, this._cancellable);
            if (!res.ok && res.stderr)
                console.warn(`[DevDeck] Action ${action} on ${svc.name}: ${res.stderr.trim()}`);
        } catch (e) {
            console.error(`[DevDeck] Action error on ${svc.name}: ${e.message}`);
        } finally {
            this._busyIds.delete(svc.id);
            if (!this._destroyed && !(await this._refreshStatuses()))
                this._syncRowStates();
        }
    }

    async _handleBulkAction(action) {
        if (this._destroyed || this._bulkBusy)
            return;

        this._bulkBusy = true;
        this._syncRowStates();

        try {
            await performBulkAction(this._services, this._statusMap, action, this._cancellable);
        } catch (e) {
            console.error(`[DevDeck] Bulk action ${action} error: ${e.message}`);
        } finally {
            this._bulkBusy = false;
            if (!this._destroyed && !(await this._refreshStatuses()))
                this._syncRowStates();
        }
    }

    _readFile(path) {
        try {
            const [ok, contents] = Gio.File.new_for_path(path).load_contents(null);
            return ok ? this._decoder.decode(contents) : '';
        } catch (_e) {
            return '';
        }
    }

    _updateSysmon() {
        const line = this._readFile('/proc/stat').split('\n')[0];
        let cpu = 0;
        if (line) {
            const parts = line.trim().split(/\s+/).slice(1).map(Number);
            const idle = (parts[3] || 0) + (parts[4] || 0);
            const total = parts.reduce((a, b) => a + (b || 0), 0);
            const diffTotal = total - this._prevTotal;
            if (diffTotal > 0)
                cpu = Math.round(((diffTotal - (idle - this._prevIdle)) / diffTotal) * 100);
            this._prevIdle = idle;
            this._prevTotal = total;
        }

        const meminfo = this._readFile('/proc/meminfo');
        const getVal = key => parseInt(meminfo.match(new RegExp(`${key}:\\s+(\\d+)`))?.[1] || '0', 10);
        const totalKb = getVal('MemTotal');
        const usedKb = Math.max(0, totalKb - getVal('MemAvailable'));
        const percent = totalKb > 0 ? Math.round((usedKb / totalKb) * 100) : 0;

        this._sysmonLabel.set_text(
            `CPU ${cpu}%  ·  RAM ${(usedKb / 1048576).toFixed(1)} / ${(totalKb / 1048576).toFixed(1)} GB (${percent}%)`
        );
    }

    _restartTimer() {
        if (this._timeout)
            GLib.Source.remove(this._timeout);
        const seconds = Math.max(2, this._settings.get_int('refresh-interval'));
        this._timeout = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            if (this._destroyed)
                return GLib.SOURCE_REMOVE;
            this._refreshStatuses();
            if (this.menu.isOpen && this._settings.get_boolean('show-sysmon-footer'))
                this._updateSysmon();
            return GLib.SOURCE_CONTINUE;
        });
    }

    destroy() {
        this._destroyed = true;
        this._cancellable?.cancel();
        this._cancellable = null;
        if (this._timeout) {
            GLib.Source.remove(this._timeout);
            this._timeout = null;
        }
        if (this._menuOpenSigId) {
            this.menu.disconnect(this._menuOpenSigId);
            this._menuOpenSigId = null;
        }
        for (const sigId of this._settingsSignals || [])
            this._settings?.disconnect(sigId);
        this._settingsSignals = [];
        super.destroy();
    }
});

export default class DevDeckExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._repositionIdleId = null;

        this._indicator = new DevDeckIndicator(this, this._settings);
        Main.panel.addToStatusArea(
            this.uuid,
            this._indicator,
            this._settings.get_int('panel-index'),
            this._getValidPosition()
        );

        this._positionSignals = [
            this._settings.connect('changed::panel-position', () => this._scheduleReposition()),
            this._settings.connect('changed::panel-index', () => this._scheduleReposition()),
        ];
    }

    _getValidPosition() {
        const position = this._settings.get_string('panel-position');
        return ['left', 'center', 'right'].includes(position) ? position : 'right';
    }

    _scheduleReposition() {
        if (this._repositionIdleId)
            GLib.Source.remove(this._repositionIdleId);
        this._repositionIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._repositionIdleId = null;
            this._repositionIndicator();
            return GLib.SOURCE_REMOVE;
        });
    }

    _repositionIndicator() {
        if (!this._indicator || !this._settings)
            return;

        const boxes = {
            left: Main.panel._leftBox,
            center: Main.panel._centerBox,
            right: Main.panel._rightBox,
        };
        const targetBox = boxes[this._getValidPosition()] || Main.panel._rightBox;
        const container = this._indicator.container;
        if (!container || !targetBox)
            return;

        container.get_parent()?.remove_child(container);
        const clampedIndex = Math.max(0, Math.min(this._settings.get_int('panel-index'), targetBox.get_n_children()));
        targetBox.insert_child_at_index(container, clampedIndex);
        container.show();
        Main.panel.queue_relayout();
    }

    disable() {
        if (this._repositionIdleId) {
            GLib.Source.remove(this._repositionIdleId);
            this._repositionIdleId = null;
        }
        for (const sigId of this._positionSignals || [])
            this._settings?.disconnect(sigId);
        this._positionSignals = [];
        this._indicator?.destroy();
        this._indicator = null;
        this._settings = null;
    }
}
