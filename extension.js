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
    getServiceGIcon,
    getServiceIconSpec,
    loadServices,
    pollAllServices,
    performServiceAction,
    performBulkAction,
} from './serviceManager.js';

const DevServerIndicator = GObject.registerClass(
class DevServerIndicator extends PanelMenu.Button {
    _init(extension, settings, initialStatusMap = null) {
        super._init(0.5, 'DevDeck');

        this._extension = extension;
        this._settings = settings;
        this._cancellable = new Gio.Cancellable();
        this._decoder = new TextDecoder('utf-8');
        this._prevIdle = 0;
        this._prevTotal = 0;

        this._services = loadServices(this._settings);
        this._statusMap = initialStatusMap ? new Map(initialStatusMap) : new Map();
        this._busyIds = new Set();
        this._bulkBusy = false;
        this._polling = false;
        this._destroyed = false;
        this._lastTopBarKey = null;
        this._rowWidgets = new Map();

        // 1. Top Bar Box (displays icons of currently running/paused software)
        this._topBox = new St.BoxLayout({
            style_class: 'devserver-panel-box',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this._topBox);

        // 2. Build Dropdown Menu
        this._buildMenu();

        // 3. Connect GSettings listeners for live UI updates
        this._settingsSignals = [];
        const watchKeys = [
            'services-json',
            'topbar-display-mode',
            'show-paused-in-topbar',
            'hide-uninstalled',
            'show-sysmon-footer',
            'panel-position',
            'refresh-interval',
        ];
        for (const key of watchKeys) {
            const sigId = this._settings.connect(`changed::${key}`, () => {
                if (this._destroyed)
                    return;
                if (key === 'services-json') {
                    this._services = loadServices(this._settings);
                    this._rebuildServiceRows();
                    this._refreshStatuses();
                } else if (key === 'hide-uninstalled') {
                    this._rebuildServiceRows();
                } else if (key === 'topbar-display-mode' || key === 'show-paused-in-topbar') {
                    this._lastTopBarKey = null;
                    this._updateTopBar();
                } else if (key === 'show-sysmon-footer') {
                    this._updateSysmonVisibility();
                } else if (key === 'panel-position') {
                    this._updatePositionButtons();
                } else if (key === 'refresh-interval') {
                    this._restartTimer();
                }
            });
            this._settingsSignals.push(sigId);
        }

        // Refresh immediately whenever the user opens the menu
        this._menuOpenSigId = this.menu.connect('open-state-changed', (_menu, isOpen) => {
            if (isOpen && !this._destroyed) {
                this._refreshStatuses();
                if (this._settings.get_boolean('show-sysmon-footer'))
                    this._updateSysmon();
            }
        });

        // Initial render + polling
        this._rebuildServiceRows();
        this._updateTopBar();
        this._updatePositionButtons();
        this._updateSysmonVisibility();
        this._refreshStatuses();
        this._restartTimer();
    }

    getStatusSnapshot() {
        return new Map(this._statusMap);
    }

    _buildMenu() {
        // Header row
        const headerItem = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'devserver-header-item',
        });

        const headerBox = new St.BoxLayout({
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'devserver-header-box',
        });

        const titleCol = new St.BoxLayout({
            vertical: true,
            x_expand: true,
        });

        const titleLabel = new St.Label({
            text: 'DevDeck',
            style_class: 'devserver-title',
        });
        this._summaryLabel = new St.Label({
            text: 'Memeriksa status...',
            style_class: 'devserver-summary',
        });
        titleCol.add_child(titleLabel);
        titleCol.add_child(this._summaryLabel);

        this._refreshBtn = new St.Button({
            child: new St.Icon({
                icon_name: 'view-refresh-symbolic',
                icon_size: 14,
            }),
            style_class: 'devserver-icon-btn',
            can_focus: true,
            accessible_name: 'Refresh status',
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._refreshBtn.connect('clicked', () => this._refreshStatuses());

        headerBox.add_child(titleCol);
        headerBox.add_child(this._refreshBtn);
        headerItem.add_child(headerBox);
        this.menu.addMenuItem(headerItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Scrollable services list
        const listSection = new PopupMenu.PopupMenuSection();
        this._scrollView = new St.ScrollView({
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
        this._scrollView.set_child(this._servicesBox);
        listSection.box.add_child(this._scrollView);
        this.menu.addMenuItem(listSection);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Bulk actions bar (Start All / Pause All / Stop All)
        const bulkItem = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'devserver-bulk-item',
        });
        const bulkBox = new St.BoxLayout({
            x_expand: true,
            style_class: 'devserver-bulk-box',
        });

        this._startAllBtn = this._createPillButton('media-playback-start-symbolic', 'Start All', 'devserver-bulk-start');
        this._pauseAllBtn = this._createPillButton('media-playback-pause-symbolic', 'Pause All', 'devserver-bulk-pause');
        this._stopAllBtn = this._createPillButton('media-playback-stop-symbolic', 'Stop All', 'devserver-bulk-stop');

        this._startAllBtn.connect('clicked', () => this._handleBulkAction('start'));
        this._pauseAllBtn.connect('clicked', () => this._handleBulkAction('pause'));
        this._stopAllBtn.connect('clicked', () => this._handleBulkAction('stop'));

        bulkBox.add_child(this._startAllBtn);
        bulkBox.add_child(this._pauseAllBtn);
        bulkBox.add_child(this._stopAllBtn);
        bulkItem.add_child(bulkBox);
        this.menu.addMenuItem(bulkItem);

        // Optional compact CPU/RAM sysmon footer
        this._sysmonSep = new PopupMenu.PopupSeparatorMenuItem();
        this.menu.addMenuItem(this._sysmonSep);

        this._sysmonItem = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'devserver-sysmon-item',
        });
        this._sysmonLabel = new St.Label({
            text: 'CPU --%  ·  RAM -- / -- GB',
            style_class: 'devserver-sysmon-label',
            x_expand: true,
        });
        this._sysmonItem.add_child(this._sysmonLabel);
        this.menu.addMenuItem(this._sysmonItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Quick Top Bar Position Switcher (Kiri / Tengah / Kanan)
        const posItem = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'devserver-pos-item',
        });
        const posBox = new St.BoxLayout({
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'devserver-pos-box',
        });
        const posLabel = new St.Label({
            text: 'Posisi:',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'devserver-pos-label',
        });
        posBox.add_child(posLabel);

        this._posButtons = {};
        const posOptions = [
            {id: 'left', label: 'Kiri'},
            {id: 'center', label: 'Tengah'},
            {id: 'right', label: 'Kanan'},
        ];
        const segBox = new St.BoxLayout({
            x_expand: true,
            style_class: 'devserver-pos-group',
        });
        for (const opt of posOptions) {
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
        posItem.add_child(posBox);
        this.menu.addMenuItem(posItem);

        // Settings button
        const prefsItem = new PopupMenu.PopupImageMenuItem('Pengaturan Server & Posisi...', 'preferences-system-symbolic');
        prefsItem.connect('activate', () => {
            this.menu.close();
            this._extension.openPreferences();
        });
        this.menu.addMenuItem(prefsItem);
    }

    _createPillButton(iconName, text, extraClass) {
        const box = new St.BoxLayout({
            y_align: Clutter.ActorAlign.CENTER,
            x_align: Clutter.ActorAlign.CENTER,
            style_class: 'devserver-pill-content',
        });
        box.add_child(new St.Icon({
            icon_name: iconName,
            icon_size: 12,
        }));
        box.add_child(new St.Label({
            text,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        return new St.Button({
            child: box,
            x_expand: true,
            can_focus: true,
            style_class: `devserver-bulk-btn ${extraClass}`,
        });
    }

    _getVisibleServices() {
        const hideUninstalled = this._settings.get_boolean('hide-uninstalled');
        return this._services.filter(svc => {
            if (!svc.enabled)
                return false;
            if (hideUninstalled) {
                const info = this._statusMap.get(svc.id);
                if (info && info.state === 'not-installed')
                    return false;
            }
            return true;
        });
    }

    _createServiceIconActor(svc, size, baseClass, stateClass) {
        const spec = getServiceIconSpec(this._extension.path, svc);
        if (spec.kind === 'initials') {
            const label = new St.Label({
                text: spec.text,
                style_class: `${baseClass} devserver-initial-badge ${stateClass}`,
                y_align: Clutter.ActorAlign.CENTER,
            });
            return {actor: label, isInitials: true};
        }

        const icon = new St.Icon({
            gicon: spec.gicon,
            icon_size: size,
            style_class: `${baseClass} ${stateClass}`,
            y_align: Clutter.ActorAlign.CENTER,
        });
        return {actor: icon, isInitials: false};
    }

    _rebuildServiceRows() {
        this._servicesBox.destroy_all_children();
        this._rowWidgets.clear();

        const visible = this._getVisibleServices();
        if (visible.length === 0) {
            const emptyLabel = new St.Label({
                text: 'Tidak ada service aktif terdeteksi.\nTambahkan atau atur di Pengaturan.',
                style_class: 'devserver-empty-label',
                x_expand: true,
            });
            this._servicesBox.add_child(emptyLabel);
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

            const iconBundle = this._createServiceIconActor(
                svc,
                18,
                'devserver-row-icon',
                'devserver-icon-stopped'
            );
            const icon = iconBundle.actor;

            const infoCol = new St.BoxLayout({
                vertical: true,
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
                style_class: 'devserver-row-info',
            });

            const nameLabel = new St.Label({
                text: svc.name,
                style_class: 'devserver-row-name',
            });
            const statusLabel = new St.Label({
                text: 'Checking...',
                style_class: 'devserver-row-status',
            });
            infoCol.add_child(nameLabel);
            infoCol.add_child(statusLabel);

            const controls = new St.BoxLayout({
                style_class: 'devserver-controls',
                y_align: Clutter.ActorAlign.CENTER,
            });

            const startBtn = new St.Button({
                child: new St.Icon({icon_name: 'media-playback-start-symbolic', icon_size: 13}),
                style_class: 'devserver-action-btn devserver-btn-start',
                can_focus: true,
                accessible_name: `Start ${svc.name}`,
            });
            const pauseBtn = new St.Button({
                child: new St.Icon({icon_name: 'media-playback-pause-symbolic', icon_size: 13}),
                style_class: 'devserver-action-btn devserver-btn-pause',
                can_focus: true,
                accessible_name: `Pause ${svc.name}`,
            });
            const stopBtn = new St.Button({
                child: new St.Icon({icon_name: 'media-playback-stop-symbolic', icon_size: 13}),
                style_class: 'devserver-action-btn devserver-btn-stop',
                can_focus: true,
                accessible_name: `Stop ${svc.name}`,
            });

            startBtn.connect('clicked', () => this._handleServiceAction(svc, 'start'));
            pauseBtn.connect('clicked', () => this._handleServiceAction(svc, 'pause'));
            stopBtn.connect('clicked', () => this._handleServiceAction(svc, 'stop'));

            controls.add_child(startBtn);
            controls.add_child(pauseBtn);
            controls.add_child(stopBtn);

            row.add_child(dot);
            row.add_child(icon);
            row.add_child(infoCol);
            row.add_child(controls);

            this._servicesBox.add_child(row);
            this._rowWidgets.set(svc.id, {
                row,
                dot,
                icon,
                isInitials: iconBundle.isInitials,
                statusLabel,
                startBtn,
                pauseBtn,
                stopBtn,
            });
        }

        this._syncRowStates();
    }

    _syncRowStates() {
        const visible = this._getVisibleServices();
        // Rebuild if the set of visible service IDs changed (e.g. newly detected installed/uninstalled)
        if (visible.length !== this._rowWidgets.size || visible.some(s => !this._rowWidgets.has(s.id))) {
            this._rebuildServiceRows();
            return;
        }

        let runningCount = 0;
        let pausedCount = 0;

        for (const svc of visible) {
            const widgets = this._rowWidgets.get(svc.id);
            if (!widgets)
                continue;

            const info = this._statusMap.get(svc.id) || {state: 'stopped', installed: true, detail: ''};
            const isBusy = this._bulkBusy || this._busyIds.has(svc.id);
            const state = info.state;

            if (state === 'running')
                runningCount++;
            else if (state === 'paused')
                pausedCount++;

            // Dot & icon classes
            widgets.dot.style_class = `devserver-status-dot devserver-dot-${state}`;
            const badgeClass = widgets.isInitials ? ' devserver-initial-badge devserver-initial-row' : '';
            widgets.icon.style_class = `devserver-row-icon${badgeClass} devserver-icon-${state}`;

            // Status subtitle text
            let statusText = 'Stopped';
            if (isBusy)
                statusText = 'Memproses...';
            else if (state === 'running')
                statusText = 'Running';
            else if (state === 'paused')
                statusText = 'Paused';
            else if (state === 'starting')
                statusText = 'Starting...';
            else if (state === 'stopping')
                statusText = 'Stopping...';
            else if (state === 'not-installed')
                statusText = 'Tidak terpasang';

            widgets.statusLabel.set_text(statusText);
            widgets.statusLabel.style_class = `devserver-row-status devserver-text-${isBusy ? 'busy' : state}`;

            const canStart = !isBusy && (state === 'stopped' || state === 'paused');
            const canPause = !isBusy && (state === 'running' || state === 'paused');
            const canStop = !isBusy && (state === 'running' || state === 'paused');

            this._setButtonEnabled(widgets.startBtn, canStart);
            this._setButtonEnabled(widgets.pauseBtn, canPause);
            this._setButtonEnabled(widgets.stopBtn, canStop);

            if (state === 'paused')
                widgets.pauseBtn.add_style_class_name('devserver-btn-paused-active');
            else
                widgets.pauseBtn.remove_style_class_name('devserver-btn-paused-active');
        }

        // Update header summary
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
        const visible = this._getVisibleServices();
        let hasStartable = false;
        let hasPausable = false;
        let hasStoppable = false;

        for (const svc of visible) {
            const info = this._statusMap.get(svc.id);
            if (!info || info.state === 'not-installed')
                continue;
            if (info.state === 'stopped' || info.state === 'paused')
                hasStartable = true;
            if (info.state === 'running')
                hasPausable = true;
            if (info.state === 'running' || info.state === 'paused')
                hasStoppable = true;
        }

        this._setButtonEnabled(this._startAllBtn, !this._bulkBusy && hasStartable);
        this._setButtonEnabled(this._pauseAllBtn, !this._bulkBusy && hasPausable);
        this._setButtonEnabled(this._stopAllBtn, !this._bulkBusy && hasStoppable);
    }

    _updateTopBar() {
        const displayMode = this._settings.get_string('topbar-display-mode');
        const showPaused = this._settings.get_boolean('show-paused-in-topbar');

        const activeItems = [];
        for (const svc of this._services) {
            if (!svc.enabled)
                continue;
            const info = this._statusMap.get(svc.id);
            if (!info)
                continue;
            if (info.state === 'running')
                activeItems.push({svc, state: 'running'});
            else if (showPaused && info.state === 'paused')
                activeItems.push({svc, state: 'paused'});
        }

        const key = `${displayMode}|${showPaused}|` + activeItems.map(a => `${a.svc.id}:${a.svc.icon}:${a.svc.customIcon || ''}:${a.svc.name}:${a.state}`).join(',');
        if (key === this._lastTopBarKey)
            return;
        this._lastTopBarKey = key;

        this._topBox.destroy_all_children();

        if (activeItems.length === 0) {
            const idleIcon = new St.Icon({
                gicon: getServiceGIcon(this._extension.path, 'server'),
                icon_size: 16,
                style_class: 'system-status-icon devserver-topbar-icon-idle',
                y_align: Clutter.ActorAlign.CENTER,
            });
            this._topBox.add_child(idleIcon);

            if (displayMode === 'icons-names') {
                this._topBox.add_child(new St.Label({
                    text: 'Idle',
                    style_class: 'devserver-topbar-name devserver-topbar-idle-text',
                    y_align: Clutter.ActorAlign.CENTER,
                }));
            }
            return;
        }

        for (const item of activeItems) {
            const chip = new St.BoxLayout({
                style_class: `devserver-topbar-chip devserver-topbar-chip-${item.state}`,
                y_align: Clutter.ActorAlign.CENTER,
            });

            const baseClass = item.svc.icon === 'initials'
                ? 'devserver-initial-topbar'
                : 'system-status-icon';
            const {actor: iconActor, isInitials} = this._createServiceIconActor(
                item.svc,
                16,
                baseClass,
                `devserver-topbar-icon-${item.state}`
            );
            if (isInitials && !iconActor.has_style_class_name('devserver-initial-topbar'))
                iconActor.add_style_class_name('devserver-initial-topbar');
            chip.add_child(iconActor);

            if (displayMode === 'icons-names') {
                chip.add_child(new St.Label({
                    text: item.svc.name,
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
            return;
        this._polling = true;
        try {
            const latest = await pollAllServices(this._services, this._cancellable);
            if (this._destroyed)
                return;
            this._statusMap = latest;
            this._syncRowStates();
            this._updateTopBar();
        } catch (e) {
            if (!this._destroyed)
                console.error(`[LocalDevServers] Poll error: ${e.message}`);
        } finally {
            this._polling = false;
        }
    }

    async _handleServiceAction(svc, action) {
        if (this._destroyed || this._bulkBusy || this._busyIds.has(svc.id))
            return;

        const info = this._statusMap.get(svc.id) || {state: 'stopped'};
        this._busyIds.add(svc.id);
        this._syncRowStates();

        try {
            const res = await performServiceAction(svc, action, info.state, this._cancellable);
            if (!res.ok && res.stderr)
                console.warn(`[LocalDevServers] Action ${action} on ${svc.name}: ${res.stderr.trim()}`);
        } catch (e) {
            console.error(`[LocalDevServers] Action error on ${svc.name}: ${e.message}`);
        } finally {
            this._busyIds.delete(svc.id);
            if (!this._destroyed) {
                await this._refreshStatuses();
                this._syncRowStates();
            }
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
            console.error(`[LocalDevServers] Bulk action ${action} error: ${e.message}`);
        } finally {
            this._bulkBusy = false;
            if (!this._destroyed) {
                await this._refreshStatuses();
                this._syncRowStates();
            }
        }
    }

    _readFile(path) {
        try {
            const file = Gio.File.new_for_path(path);
            const [ok, contents] = file.load_contents(null);
            if (ok)
                return this._decoder.decode(contents);
        } catch (_e) {
            return '';
        }
        return '';
    }

    _updateSysmon() {
        const stat = this._readFile('/proc/stat');
        const line = stat.split('\n')[0];
        let cpu = 0;
        if (line) {
            const parts = line.trim().split(/\s+/).slice(1).map(Number);
            const idle = (parts[3] || 0) + (parts[4] || 0);
            const total = parts.reduce((a, b) => a + (b || 0), 0);
            const diffIdle = idle - this._prevIdle;
            const diffTotal = total - this._prevTotal;
            this._prevIdle = idle;
            this._prevTotal = total;
            if (diffTotal > 0)
                cpu = Math.round(((diffTotal - diffIdle) / diffTotal) * 100);
        }

        const meminfo = this._readFile('/proc/meminfo');
        const getVal = key => {
            const match = meminfo.match(new RegExp(`${key}:\\s+(\\d+)`));
            return match ? parseInt(match[1], 10) : 0;
        };
        const totalKb = getVal('MemTotal');
        const availKb = getVal('MemAvailable');
        const usedKb = Math.max(0, totalKb - availKb);
        const percent = totalKb > 0 ? Math.round((usedKb / totalKb) * 100) : 0;
        const usedGb = (usedKb / 1048576).toFixed(1);
        const totalGb = (totalKb / 1048576).toFixed(1);

        this._sysmonLabel.set_text(`CPU ${cpu}%  ·  RAM ${usedGb} / ${totalGb} GB (${percent}%)`);
    }

    _restartTimer() {
        if (this._timeout) {
            GLib.Source.remove(this._timeout);
            this._timeout = null;
        }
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
        if (this._cancellable) {
            this._cancellable.cancel();
            this._cancellable = null;
        }
        if (this._timeout) {
            GLib.Source.remove(this._timeout);
            this._timeout = null;
        }
        if (this._menuOpenSigId) {
            this.menu.disconnect(this._menuOpenSigId);
            this._menuOpenSigId = null;
        }
        if (this._settings && this._settingsSignals) {
            for (const sigId of this._settingsSignals)
                this._settings.disconnect(sigId);
            this._settingsSignals = [];
        }
        super.destroy();
    }
});

export default class CustomSysmonExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._repositionIdleId = null;

        const position = this._getValidPosition();
        const index = this._settings.get_int('panel-index');

        this._indicator = new DevServerIndicator(this, this._settings);
        Main.panel.addToStatusArea(this.uuid, this._indicator, index, position);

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
        if (this._repositionIdleId) {
            GLib.Source.remove(this._repositionIdleId);
            this._repositionIdleId = null;
        }
        this._repositionIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._repositionIdleId = null;
            this._repositionIndicator();
            return GLib.SOURCE_REMOVE;
        });
    }

    _repositionIndicator() {
        if (!this._indicator || !this._settings)
            return;

        const position = this._getValidPosition();
        const index = this._settings.get_int('panel-index');
        const boxes = {
            left: Main.panel._leftBox,
            center: Main.panel._centerBox,
            right: Main.panel._rightBox,
        };
        const targetBox = boxes[position] || Main.panel._rightBox;
        const container = this._indicator.container;
        if (!container || !targetBox)
            return;

        const currentParent = container.get_parent();
        if (currentParent)
            currentParent.remove_child(container);

        const nChildren = targetBox.get_n_children();
        const clampedIndex = Math.max(0, Math.min(index, nChildren));
        targetBox.insert_child_at_index(container, clampedIndex);
        container.show();

        Main.panel.queue_relayout();
    }

    disable() {
        if (this._repositionIdleId) {
            GLib.Source.remove(this._repositionIdleId);
            this._repositionIdleId = null;
        }
        if (this._settings && this._positionSignals) {
            for (const sigId of this._positionSignals)
                this._settings.disconnect(sigId);
            this._positionSignals = [];
        }
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
        this._settings = null;
    }
}
