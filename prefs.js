import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {
    ICON_OPTIONS,
    SERVICE_TYPES,
    DEFAULT_SERVICES,
    getServiceIconSpec,
    loadServices,
    saveServices,
    normalizeService,
    autoDetectServices,
} from './serviceManager.js';

const POSITION_OPTIONS = [
    {id: 'left', label: 'Kiri (Left)'},
    {id: 'center', label: 'Tengah (Center)'},
    {id: 'right', label: 'Kanan (Right)'},
];

const DISPLAY_MODE_OPTIONS = [
    {id: 'icons', label: 'Ikon Saja'},
    {id: 'icons-count', label: 'Ikon + Jumlah Aktif'},
    {id: 'icons-names', label: 'Ikon + Nama Service'},
];

export default class CustomSysmonPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(640, 620);

        this._buildAppearancePage(window, settings);
        this._buildServicesPage(window, settings);
    }

    _buildAppearancePage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: 'Tampilan & Posisi',
            icon_name: 'preferences-desktop-display-symbolic',
        });

        // Position Group
        const posGroup = new Adw.PreferencesGroup({
            title: 'Posisi di Top Bar',
            description: 'Pindahkan indikator ke sisi kiri, tengah, atau kanan panel atas GNOME.',
        });

        const posRow = new Adw.ComboRow({
            title: 'Posisi Top Bar',
            subtitle: 'Perubahan langsung diterapkan tanpa restart GNOME',
            model: Gtk.StringList.new(POSITION_OPTIONS.map(o => o.label)),
        });
        const syncPosRow = () => {
            const cur = settings.get_string('panel-position');
            const idx = Math.max(0, POSITION_OPTIONS.findIndex(o => o.id === cur));
            if (posRow.selected !== idx)
                posRow.selected = idx;
        };
        syncPosRow();
        posRow.connect('notify::selected', () => {
            const opt = POSITION_OPTIONS[posRow.selected];
            if (opt && settings.get_string('panel-position') !== opt.id)
                settings.set_string('panel-position', opt.id);
        });
        const posSig = settings.connect('changed::panel-position', syncPosRow);
        window.connect('close-request', () => {
            settings.disconnect(posSig);
            return false;
        });
        posGroup.add(posRow);

        const indexRow = new Adw.SpinRow({
            title: 'Urutan Posisi (Index)',
            subtitle: '0 menempatkan di urutan paling awal pada area yang dipilih',
            adjustment: new Gtk.Adjustment({
                lower: 0,
                upper: 20,
                step_increment: 1,
                value: settings.get_int('panel-index'),
            }),
        });
        settings.bind('panel-index', indexRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        posGroup.add(indexRow);

        page.add(posGroup);

        // Display Group
        const displayGroup = new Adw.PreferencesGroup({
            title: 'Tampilan Indikator & Menu',
            description: 'Atur bagaimana software yang sedang berjalan ditampilkan di top bar dan dropdown.',
        });

        const modeRow = new Adw.ComboRow({
            title: 'Gaya Top Bar',
            subtitle: 'Pilih format tampilan ikon software aktif di top bar',
            model: Gtk.StringList.new(DISPLAY_MODE_OPTIONS.map(o => o.label)),
        });
        const curMode = settings.get_string('topbar-display-mode');
        modeRow.selected = Math.max(0, DISPLAY_MODE_OPTIONS.findIndex(o => o.id === curMode));
        modeRow.connect('notify::selected', () => {
            const opt = DISPLAY_MODE_OPTIONS[modeRow.selected];
            if (opt)
                settings.set_string('topbar-display-mode', opt.id);
        });
        displayGroup.add(modeRow);

        const showPausedRow = new Adw.SwitchRow({
            title: 'Tampilkan Service Pause di Top Bar',
            subtitle: 'Menampilkan ikon putih redup untuk server yang sedang di-pause',
        });
        settings.bind('show-paused-in-topbar', showPausedRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        displayGroup.add(showPausedRow);

        const hideUninstalledRow = new Adw.SwitchRow({
            title: 'Sembunyikan Service Tidak Terpasang',
            subtitle: 'Otomatis menyembunyikan service systemd yang belum terinstall di sistem',
        });
        settings.bind('hide-uninstalled', hideUninstalledRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        displayGroup.add(hideUninstalledRow);

        const sysmonFooterRow = new Adw.SwitchRow({
            title: 'Tampilkan Ringkasan CPU & RAM',
            subtitle: 'Menampilkan penggunaan CPU dan RAM ringkas di bagian bawah dropdown',
        });
        settings.bind('show-sysmon-footer', sysmonFooterRow, 'active', Gio.SettingsBindFlags.DEFAULT);
        displayGroup.add(sysmonFooterRow);

        const intervalRow = new Adw.SpinRow({
            title: 'Interval Refresh (detik)',
            subtitle: 'Seberapa sering status server diperiksa secara otomatis',
            adjustment: new Gtk.Adjustment({
                lower: 2,
                upper: 60,
                step_increment: 1,
                value: settings.get_int('refresh-interval'),
            }),
        });
        settings.bind('refresh-interval', intervalRow, 'value', Gio.SettingsBindFlags.DEFAULT);
        displayGroup.add(intervalRow);

        page.add(displayGroup);
        window.add(page);
    }

    _buildServicesPage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: 'Daftar Server',
            icon_name: 'network-server-symbolic',
        });

        // Quick action bar group
        const actionsGroup = new Adw.PreferencesGroup({
            title: 'Kelola Service Development',
            description: 'Tambahkan Apache, MySQL, PostgreSQL, Docker, container, atau perintah dev custom lainnya.',
        });

        const btnBox = new Gtk.Box({
            orientation: Gtk.Orientation.HORIZONTAL,
            spacing: 8,
            margin_top: 4,
            margin_bottom: 4,
        });

        const addBtn = new Gtk.Button({
            label: 'Tambah Service',
            css_classes: ['suggested-action'],
            hexpand: true,
        });

        const detectBtn = new Gtk.Button({
            label: 'Deteksi Otomatis',
            hexpand: true,
        });

        const resetBtn = new Gtk.Button({
            label: 'Reset Default',
        });

        btnBox.append(addBtn);
        btnBox.append(detectBtn);
        btnBox.append(resetBtn);
        actionsGroup.add(btnBox);
        page.add(actionsGroup);

        // Dynamic service list group
        const listGroup = new Adw.PreferencesGroup({
            title: 'Server & Software Terdaftar',
        });
        page.add(listGroup);

        let renderedRows = [];

        const renderList = () => {
            for (const row of renderedRows)
                listGroup.remove(row);
            renderedRows = [];

            const services = loadServices(settings);
            if (services.length === 0) {
                const emptyRow = new Adw.ActionRow({
                    title: 'Belum ada service terdaftar',
                    subtitle: 'Klik "Tambah Service" atau "Deteksi Otomatis" di atas.',
                });
                listGroup.add(emptyRow);
                renderedRows.push(emptyRow);
                return;
            }

            services.forEach((svc, idx) => {
                const typeInfo = SERVICE_TYPES.find(t => t.id === svc.type);
                const targetLabel = svc.type === 'custom'
                    ? (svc.startCmd || svc.processPattern || 'Custom')
                    : svc.target;

                const row = new Adw.ActionRow({
                    title: svc.name,
                    subtitle: `${typeInfo ? typeInfo.label : svc.type} · ${targetLabel}`,
                });

                const iconWidget = this._createPrefIconWidget(svc);
                row.add_prefix(iconWidget);

                const toggle = new Gtk.Switch({
                    active: svc.enabled,
                    valign: Gtk.Align.CENTER,
                });
                toggle.connect('state-set', (_sw, state) => {
                    const updated = loadServices(settings);
                    if (updated[idx]) {
                        updated[idx].enabled = state;
                        saveServices(settings, updated);
                    }
                    return false;
                });

                const upBtn = new Gtk.Button({
                    icon_name: 'go-up-symbolic',
                    valign: Gtk.Align.CENTER,
                    css_classes: ['flat'],
                    tooltip_text: 'Geser ke atas',
                    sensitive: idx > 0,
                });
                upBtn.connect('clicked', () => {
                    const updated = loadServices(settings);
                    if (idx > 0) {
                        [updated[idx - 1], updated[idx]] = [updated[idx], updated[idx - 1]];
                        saveServices(settings, updated);
                        renderList();
                    }
                });

                const downBtn = new Gtk.Button({
                    icon_name: 'go-down-symbolic',
                    valign: Gtk.Align.CENTER,
                    css_classes: ['flat'],
                    tooltip_text: 'Geser ke bawah',
                    sensitive: idx < services.length - 1,
                });
                downBtn.connect('clicked', () => {
                    const updated = loadServices(settings);
                    if (idx < updated.length - 1) {
                        [updated[idx + 1], updated[idx]] = [updated[idx], updated[idx + 1]];
                        saveServices(settings, updated);
                        renderList();
                    }
                });

                const editBtn = new Gtk.Button({
                    icon_name: 'document-edit-symbolic',
                    valign: Gtk.Align.CENTER,
                    css_classes: ['flat'],
                    tooltip_text: 'Edit service',
                });
                editBtn.connect('clicked', () => {
                    this._openServiceEditor(window, svc, edited => {
                        const updated = loadServices(settings);
                        updated[idx] = edited;
                        saveServices(settings, updated);
                        renderList();
                    });
                });

                const delBtn = new Gtk.Button({
                    icon_name: 'user-trash-symbolic',
                    valign: Gtk.Align.CENTER,
                    css_classes: ['flat', 'destructive-action'],
                    tooltip_text: 'Hapus service',
                });
                delBtn.connect('clicked', () => {
                    const updated = loadServices(settings);
                    updated.splice(idx, 1);
                    saveServices(settings, updated);
                    renderList();
                });

                row.add_suffix(toggle);
                row.add_suffix(upBtn);
                row.add_suffix(downBtn);
                row.add_suffix(editBtn);
                row.add_suffix(delBtn);

                listGroup.add(row);
                renderedRows.push(row);
            });
        };

        addBtn.connect('clicked', () => {
            this._openServiceEditor(window, null, created => {
                const updated = loadServices(settings);
                updated.push(created);
                saveServices(settings, updated);
                renderList();
                window.add_toast(new Adw.Toast({title: `Service "${created.name}" ditambahkan`}));
            });
        });

        detectBtn.connect('clicked', async () => {
            detectBtn.sensitive = false;
            try {
                const current = loadServices(settings);
                const found = await autoDetectServices(current);
                if (found.length > 0) {
                    saveServices(settings, [...current, ...found]);
                    renderList();
                    window.add_toast(new Adw.Toast({title: `${found.length} service baru terdeteksi dan ditambahkan`}));
                } else {
                    window.add_toast(new Adw.Toast({title: 'Semua service yang terpasang sudah terdaftar'}));
                }
            } finally {
                detectBtn.sensitive = true;
            }
        });

        resetBtn.connect('clicked', () => {
            saveServices(settings, DEFAULT_SERVICES);
            renderList();
            window.add_toast(new Adw.Toast({title: 'Daftar service dikembalikan ke default'}));
        });

        renderList();
        window.add(page);
    }

    _createPrefIconWidget(service) {
        const spec = getServiceIconSpec(this.path, service);
        if (spec.kind === 'initials') {
            return new Gtk.Label({
                label: `[${spec.text}]`,
                valign: Gtk.Align.CENTER,
                width_chars: 4,
                css_classes: ['monospace', 'heading'],
            });
        }
        const img = Gtk.Image.new_from_gicon(spec.gicon);
        img.set_pixel_size(20);
        img.set_valign(Gtk.Align.CENTER);
        return img;
    }

    _openServiceEditor(parentWindow, existingService, onSave) {
        const isEdit = Boolean(existingService);
        const initial = existingService
            ? normalizeService(existingService)
            : normalizeService({
                id: `svc-${Date.now()}`,
                name: '',
                type: 'systemd',
                target: '',
                icon: 'initials',
                customIcon: '',
                enabled: true,
            });

        const dialog = new Adw.Window({
            title: isEdit ? `Edit ${initial.name}` : 'Tambah Service Baru',
            transient_for: parentWindow,
            modal: true,
            default_width: 500,
            default_height: 560,
        });

        const toolbarView = new Adw.ToolbarView();
        const headerBar = new Adw.HeaderBar({
            show_end_title_buttons: false,
            show_start_title_buttons: false,
        });

        const cancelBtn = new Gtk.Button({label: 'Batal'});
        cancelBtn.connect('clicked', () => dialog.close());
        headerBar.pack_start(cancelBtn);

        const saveBtn = new Gtk.Button({
            label: 'Simpan',
            css_classes: ['suggested-action'],
        });
        headerBar.pack_end(saveBtn);
        toolbarView.add_top_bar(headerBar);

        const contentPage = new Adw.PreferencesPage();
        const mainGroup = new Adw.PreferencesGroup({
            title: 'Informasi Service',
        });

        const nameRow = new Adw.EntryRow({
            title: 'Nama Tampilan (contoh: Apache, Ollama, Mailpit)',
            text: initial.name,
        });
        mainGroup.add(nameRow);

        const typeRow = new Adw.ComboRow({
            title: 'Tipe Service',
            model: Gtk.StringList.new(SERVICE_TYPES.map(t => t.label)),
        });
        typeRow.selected = Math.max(0, SERVICE_TYPES.findIndex(t => t.id === initial.type));
        mainGroup.add(typeRow);

        const iconRow = new Adw.ComboRow({
            title: 'Ikon Top Bar',
            model: Gtk.StringList.new(ICON_OPTIONS.map(i => i.label)),
        });
        iconRow.selected = Math.max(0, ICON_OPTIONS.findIndex(i => i.id === initial.icon));

        const previewBox = new Gtk.Box({
            valign: Gtk.Align.CENTER,
            margin_end: 6,
        });
        iconRow.add_prefix(previewBox);
        mainGroup.add(iconRow);

        const customIconRow = new Adw.EntryRow({
            title: 'Path File Ikon (.svg / .png)',
            text: initial.customIcon,
        });
        const browseIconBtn = new Gtk.Button({
            icon_name: 'document-open-symbolic',
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
            tooltip_text: 'Pilih file ikon (.svg / .png)',
        });
        browseIconBtn.connect('clicked', () => {
            const fileDialog = new Gtk.FileDialog({
                title: 'Pilih File Ikon (.svg / .png)',
            });
            const filter = new Gtk.FileFilter();
            filter.set_name('Gambar Ikon (SVG, PNG)');
            filter.add_pattern('*.svg');
            filter.add_pattern('*.png');
            const filters = Gio.ListStore.new(Gtk.FileFilter.$gtype);
            filters.append(filter);
            fileDialog.set_filters(filters);

            fileDialog.open(dialog, null, (source, res) => {
                try {
                    const file = source.open_finish(res);
                    const filePath = file?.get_path();
                    if (filePath) {
                        customIconRow.text = filePath;
                        updatePreview();
                    }
                } catch (_e) {
                    // User cancelled file dialog
                }
            });
        });
        customIconRow.add_suffix(browseIconBtn);
        mainGroup.add(customIconRow);

        const targetRow = new Adw.EntryRow({
            title: 'Nama Unit Systemd (contoh: apache2.service)',
            text: initial.target,
        });
        mainGroup.add(targetRow);

        contentPage.add(mainGroup);

        // Custom command fields group
        const customGroup = new Adw.PreferencesGroup({
            title: 'Pengaturan Custom Command',
            description: 'Digunakan jika tipe adalah Custom Command (contoh: XAMPP, Laravel, Vite, Ollama).',
        });

        const startCmdRow = new Adw.EntryRow({
            title: 'Start Command (contoh: pkexec /opt/lampp/lampp start)',
            text: initial.startCmd,
        });
        const stopCmdRow = new Adw.EntryRow({
            title: 'Stop Command (contoh: pkexec /opt/lampp/lampp stop)',
            text: initial.stopCmd,
        });
        const processPatternRow = new Adw.EntryRow({
            title: 'Process Pattern untuk deteksi & Pause (contoh: lampp / artisan serve)',
            text: initial.processPattern,
        });
        const pauseCmdRow = new Adw.EntryRow({
            title: 'Pause Command opsional (kosongkan = SIGSTOP)',
            text: initial.pauseCmd,
        });
        const resumeCmdRow = new Adw.EntryRow({
            title: 'Resume Command opsional (kosongkan = SIGCONT)',
            text: initial.resumeCmd,
        });
        const statusCmdRow = new Adw.EntryRow({
            title: 'Status Command opsional (exit 0 = running)',
            text: initial.statusCmd,
        });

        customGroup.add(startCmdRow);
        customGroup.add(stopCmdRow);
        customGroup.add(processPatternRow);
        customGroup.add(pauseCmdRow);
        customGroup.add(resumeCmdRow);
        customGroup.add(statusCmdRow);
        contentPage.add(customGroup);

        const updatePreview = () => {
            let child = previewBox.get_first_child();
            while (child) {
                const next = child.get_next_sibling();
                previewBox.remove(child);
                child = next;
            }
            const selectedIcon = ICON_OPTIONS[iconRow.selected]?.id || 'initials';
            const previewWidget = this._createPrefIconWidget({
                name: nameRow.text.trim() || 'App',
                icon: selectedIcon,
                customIcon: customIconRow.text.trim(),
            });
            previewBox.append(previewWidget);
        };

        const updateIconFields = () => {
            const selectedIcon = ICON_OPTIONS[iconRow.selected]?.id || 'initials';
            const isFile = selectedIcon === 'custom-file';
            const isSystem = selectedIcon === 'system-icon';
            customIconRow.visible = isFile || isSystem;
            browseIconBtn.visible = isFile;
            if (isFile)
                customIconRow.title = 'Path File Ikon (.svg / .png)';
            else if (isSystem)
                customIconRow.title = 'Nama Ikon Sistem (contoh: utilities-terminal-symbolic)';
            updatePreview();
        };

        const updateFieldVisibility = () => {
            const selectedType = SERVICE_TYPES[typeRow.selected]?.id || 'systemd';
            const isCustom = selectedType === 'custom';
            targetRow.visible = !isCustom;
            customGroup.visible = isCustom;

            if (selectedType === 'systemd' || selectedType === 'systemd-user')
                targetRow.title = 'Nama Unit Systemd (contoh: mysql.service)';
            else if (selectedType === 'docker-container')
                targetRow.title = 'Nama Docker Container (contoh: mysql-dev)';
        };

        updateFieldVisibility();
        updateIconFields();
        typeRow.connect('notify::selected', updateFieldVisibility);
        iconRow.connect('notify::selected', updateIconFields);
        nameRow.connect('changed', updatePreview);
        customIconRow.connect('changed', updatePreview);

        saveBtn.connect('clicked', () => {
            const selectedType = SERVICE_TYPES[typeRow.selected]?.id || 'systemd';
            const selectedIcon = ICON_OPTIONS[iconRow.selected]?.id || 'initials';
            const name = nameRow.text.trim();
            const target = targetRow.text.trim();

            if (!name)
                return;
            if (selectedType !== 'custom' && !target)
                return;
            if (selectedType === 'custom' && !startCmdRow.text.trim() && !processPatternRow.text.trim())
                return;

            const result = normalizeService({
                id: initial.id,
                name,
                type: selectedType,
                target,
                icon: selectedIcon,
                customIcon: (selectedIcon === 'custom-file' || selectedIcon === 'system-icon')
                    ? customIconRow.text.trim()
                    : '',
                enabled: initial.enabled,
                startCmd: startCmdRow.text.trim(),
                stopCmd: stopCmdRow.text.trim(),
                pauseCmd: pauseCmdRow.text.trim(),
                resumeCmd: resumeCmdRow.text.trim(),
                statusCmd: statusCmdRow.text.trim(),
                processPattern: processPatternRow.text.trim(),
            });

            onSave(result);
            dialog.close();
        });

        toolbarView.set_content(contentPage);
        dialog.set_content(toolbarView);
        dialog.present();
    }
}
