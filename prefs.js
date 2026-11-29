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

const CUSTOM_CMD_FIELDS = [
    {key: 'startCmd', title: 'Start Command (contoh: pkexec /opt/lampp/lampp start)'},
    {key: 'stopCmd', title: 'Stop Command (contoh: pkexec /opt/lampp/lampp stop)'},
    {key: 'processPattern', title: 'Process Pattern untuk deteksi & Pause (contoh: lampp / artisan serve)'},
    {key: 'pauseCmd', title: 'Pause Command opsional (kosongkan = SIGSTOP)'},
    {key: 'resumeCmd', title: 'Resume Command opsional (kosongkan = SIGCONT)'},
    {key: 'statusCmd', title: 'Status Command opsional (exit 0 = running)'},
];

export default class DevDeckPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        window.set_default_size(640, 620);

        this._buildAppearancePage(window, settings);
        this._buildServicesPage(window, settings);
    }

    _bindCombo(window, settings, key, options, title, subtitle) {
        const row = new Adw.ComboRow({
            title,
            subtitle,
            model: Gtk.StringList.new(options.map(o => o.label)),
        });
        const sync = () => {
            const idx = Math.max(0, options.findIndex(o => o.id === settings.get_string(key)));
            if (row.selected !== idx)
                row.selected = idx;
        };
        sync();
        row.connect('notify::selected', () => {
            const opt = options[row.selected];
            if (opt && settings.get_string(key) !== opt.id)
                settings.set_string(key, opt.id);
        });
        const sig = settings.connect(`changed::${key}`, sync);
        window.connect('close-request', () => {
            settings.disconnect(sig);
            return false;
        });
        return row;
    }

    _bindSpin(settings, key, title, subtitle, lower, upper) {
        const row = new Adw.SpinRow({
            title,
            subtitle,
            adjustment: new Gtk.Adjustment({
                lower,
                upper,
                step_increment: 1,
                value: settings.get_int(key),
            }),
        });
        settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    _bindSwitch(settings, key, title, subtitle) {
        const row = new Adw.SwitchRow({title, subtitle});
        settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
        return row;
    }

    _buildAppearancePage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: 'Tampilan & Posisi',
            icon_name: 'preferences-desktop-display-symbolic',
        });

        const posGroup = new Adw.PreferencesGroup({
            title: 'Posisi di Top Bar',
            description: 'Pindahkan indikator ke sisi kiri, tengah, atau kanan panel atas GNOME.',
        });
        posGroup.add(this._bindCombo(
            window, settings, 'panel-position', POSITION_OPTIONS,
            'Posisi Top Bar', 'Perubahan langsung diterapkan tanpa restart GNOME'
        ));
        posGroup.add(this._bindSpin(
            settings, 'panel-index',
            'Urutan Posisi (Index)', '0 menempatkan di urutan paling awal pada area yang dipilih', 0, 20
        ));
        page.add(posGroup);

        const displayGroup = new Adw.PreferencesGroup({
            title: 'Tampilan Indikator & Menu',
            description: 'Atur bagaimana software yang sedang berjalan ditampilkan di top bar dan dropdown.',
        });
        displayGroup.add(this._bindCombo(
            window, settings, 'topbar-display-mode', DISPLAY_MODE_OPTIONS,
            'Gaya Top Bar', 'Pilih format tampilan ikon software aktif di top bar'
        ));
        displayGroup.add(this._bindSwitch(
            settings, 'show-paused-in-topbar',
            'Tampilkan Service Pause di Top Bar', 'Menampilkan ikon putih redup untuk server yang sedang di-pause'
        ));
        displayGroup.add(this._bindSwitch(
            settings, 'hide-uninstalled',
            'Sembunyikan Service Tidak Terpasang', 'Otomatis menyembunyikan service systemd yang belum terinstall di sistem'
        ));
        displayGroup.add(this._bindSwitch(
            settings, 'show-sysmon-footer',
            'Tampilkan Ringkasan CPU & RAM', 'Menampilkan penggunaan CPU dan RAM ringkas di bagian bawah dropdown'
        ));
        displayGroup.add(this._bindSpin(
            settings, 'refresh-interval',
            'Interval Refresh (detik)', 'Seberapa sering status server diperiksa secara otomatis', 2, 60
        ));

        page.add(displayGroup);
        window.add(page);
    }

    _buildServicesPage(window, settings) {
        const page = new Adw.PreferencesPage({
            title: 'Daftar Server',
            icon_name: 'network-server-symbolic',
        });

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
        const addBtn = new Gtk.Button({label: 'Tambah Service', css_classes: ['suggested-action'], hexpand: true});
        const detectBtn = new Gtk.Button({label: 'Deteksi Otomatis', hexpand: true});
        const resetBtn = new Gtk.Button({label: 'Reset Default'});
        btnBox.append(addBtn);
        btnBox.append(detectBtn);
        btnBox.append(resetBtn);
        actionsGroup.add(btnBox);
        page.add(actionsGroup);

        const listGroup = new Adw.PreferencesGroup({title: 'Server & Software Terdaftar'});
        page.add(listGroup);

        let renderedRows = [];

        const mutateServices = (mutator, rerender = true) => {
            const list = loadServices(settings);
            if (mutator(list) !== false) {
                saveServices(settings, list);
                if (rerender)
                    renderList();
            }
        };

        const moveService = (id, delta) => mutateServices(list => {
            const idx = list.findIndex(s => s.id === id);
            const target = idx + delta;
            if (idx === -1 || target < 0 || target >= list.length)
                return false;
            [list[idx], list[target]] = [list[target], list[idx]];
            return true;
        });

        const iconButton = (iconName, tooltip, onClick, {sensitive = true, destructive = false} = {}) => {
            const btn = new Gtk.Button({
                icon_name: iconName,
                valign: Gtk.Align.CENTER,
                css_classes: destructive ? ['flat', 'destructive-action'] : ['flat'],
                tooltip_text: tooltip,
                sensitive,
            });
            btn.connect('clicked', onClick);
            return btn;
        };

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
                const typeLabel = SERVICE_TYPES.find(t => t.id === svc.type)?.label || svc.type;
                const targetLabel = svc.type === 'custom'
                    ? (svc.startCmd || svc.processPattern || 'Custom')
                    : svc.target;

                const row = new Adw.ActionRow({
                    title: svc.name,
                    subtitle: `${typeLabel} · ${targetLabel}`,
                });
                row.add_prefix(this._createPrefIconWidget(svc));

                const toggle = new Gtk.Switch({active: svc.enabled, valign: Gtk.Align.CENTER});
                toggle.connect('state-set', (_sw, state) => {
                    mutateServices(list => {
                        const target = list.find(s => s.id === svc.id);
                        if (!target)
                            return false;
                        target.enabled = state;
                        return true;
                    }, false);
                    return false;
                });

                row.add_suffix(toggle);
                row.add_suffix(iconButton('go-up-symbolic', 'Geser ke atas', () => moveService(svc.id, -1), {sensitive: idx > 0}));
                row.add_suffix(iconButton('go-down-symbolic', 'Geser ke bawah', () => moveService(svc.id, 1), {sensitive: idx < services.length - 1}));
                row.add_suffix(iconButton('document-edit-symbolic', 'Edit service', () => {
                    this._openServiceEditor(window, svc, edited => mutateServices(list => {
                        const pos = list.findIndex(s => s.id === svc.id);
                        if (pos === -1)
                            return false;
                        list[pos] = edited;
                        return true;
                    }));
                }));
                row.add_suffix(iconButton('user-trash-symbolic', 'Hapus service', () => mutateServices(list => {
                    const pos = list.findIndex(s => s.id === svc.id);
                    if (pos === -1)
                        return false;
                    list.splice(pos, 1);
                    return true;
                }), {destructive: true}));

                listGroup.add(row);
                renderedRows.push(row);
            });
        };

        addBtn.connect('clicked', () => {
            this._openServiceEditor(window, null, created => {
                mutateServices(list => list.push(created));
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
        const initial = normalizeService(existingService || {
            id: `svc-${Date.now()}`,
            name: '',
            type: 'systemd',
            target: '',
            icon: 'initials',
            customIcon: '',
            enabled: true,
        });

        const dialog = new Adw.Window({
            title: existingService ? `Edit ${initial.name}` : 'Tambah Service Baru',
            transient_for: parentWindow,
            modal: true,
            default_width: 500,
            default_height: 560,
        });

        const toolbarView = new Adw.ToolbarView();
        const headerBar = new Adw.HeaderBar({show_end_title_buttons: false, show_start_title_buttons: false});

        const cancelBtn = new Gtk.Button({label: 'Batal'});
        cancelBtn.connect('clicked', () => dialog.close());
        headerBar.pack_start(cancelBtn);

        const saveBtn = new Gtk.Button({label: 'Simpan', css_classes: ['suggested-action']});
        headerBar.pack_end(saveBtn);
        toolbarView.add_top_bar(headerBar);

        const contentPage = new Adw.PreferencesPage();
        const mainGroup = new Adw.PreferencesGroup({title: 'Informasi Service'});

        const nameRow = new Adw.EntryRow({
            title: 'Nama Tampilan (contoh: Apache, Ollama, Mailpit)',
            text: existingService ? initial.name : '',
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
        const previewBox = new Gtk.Box({valign: Gtk.Align.CENTER, margin_end: 6});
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
            const fileDialog = new Gtk.FileDialog({title: 'Pilih File Ikon (.svg / .png)'});
            const filter = new Gtk.FileFilter();
            filter.set_name('Gambar Ikon (SVG, PNG)');
            filter.add_pattern('*.svg');
            filter.add_pattern('*.png');
            const filters = Gio.ListStore.new(Gtk.FileFilter.$gtype);
            filters.append(filter);
            fileDialog.set_filters(filters);

            fileDialog.open(dialog, null, (source, res) => {
                try {
                    const filePath = source.open_finish(res)?.get_path();
                    if (filePath) {
                        customIconRow.text = filePath;
                        updateFormState();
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

        const customGroup = new Adw.PreferencesGroup({
            title: 'Pengaturan Custom Command',
            description: 'Digunakan jika tipe adalah Custom Command (contoh: XAMPP, Laravel, Vite, Ollama).',
        });
        const cmdRows = {};
        for (const field of CUSTOM_CMD_FIELDS) {
            const row = new Adw.EntryRow({title: field.title, text: initial[field.key]});
            cmdRows[field.key] = row;
            customGroup.add(row);
        }
        contentPage.add(customGroup);

        const updatePreview = () => {
            let child = previewBox.get_first_child();
            while (child) {
                const next = child.get_next_sibling();
                previewBox.remove(child);
                child = next;
            }
            const selectedIcon = ICON_OPTIONS[iconRow.selected]?.id || 'initials';
            previewBox.append(this._createPrefIconWidget({
                name: nameRow.text.trim() || 'App',
                icon: selectedIcon,
                customIcon: customIconRow.text.trim(),
            }));
        };

        const updateFormState = () => {
            const selectedType = SERVICE_TYPES[typeRow.selected]?.id || 'systemd';
            const selectedIcon = ICON_OPTIONS[iconRow.selected]?.id || 'initials';
            const isCustom = selectedType === 'custom';
            const isFile = selectedIcon === 'custom-file';
            const isSystem = selectedIcon === 'system-icon';

            targetRow.visible = !isCustom;
            customGroup.visible = isCustom;
            targetRow.title = selectedType === 'docker-container'
                ? 'Nama Docker Container (contoh: mysql-dev)'
                : 'Nama Unit Systemd (contoh: mysql.service)';

            customIconRow.visible = isFile || isSystem;
            browseIconBtn.visible = isFile;
            if (isFile)
                customIconRow.title = 'Path File Ikon (.svg / .png)';
            else if (isSystem)
                customIconRow.title = 'Nama Ikon Sistem (contoh: utilities-terminal-symbolic)';

            const hasName = nameRow.text.trim().length > 0;
            const hasTarget = isCustom
                ? Boolean(cmdRows.startCmd.text.trim() || cmdRows.processPattern.text.trim())
                : targetRow.text.trim().length > 0;
            saveBtn.sensitive = hasName && hasTarget;

            updatePreview();
        };

        updateFormState();
        typeRow.connect('notify::selected', updateFormState);
        iconRow.connect('notify::selected', updateFormState);
        nameRow.connect('changed', updateFormState);
        targetRow.connect('changed', updateFormState);
        customIconRow.connect('changed', updateFormState);
        cmdRows.startCmd.connect('changed', updateFormState);
        cmdRows.processPattern.connect('changed', updateFormState);

        saveBtn.connect('clicked', () => {
            const selectedType = SERVICE_TYPES[typeRow.selected]?.id || 'systemd';
            const selectedIcon = ICON_OPTIONS[iconRow.selected]?.id || 'initials';

            const payload = {
                id: initial.id,
                name: nameRow.text.trim(),
                type: selectedType,
                target: targetRow.text.trim(),
                icon: selectedIcon,
                customIcon: (selectedIcon === 'custom-file' || selectedIcon === 'system-icon')
                    ? customIconRow.text.trim()
                    : '',
                enabled: initial.enabled,
            };
            for (const field of CUSTOM_CMD_FIELDS)
                payload[field.key] = cmdRows[field.key].text.trim();

            onSave(normalizeService(payload));
            dialog.close();
        });

        toolbarView.set_content(contentPage);
        dialog.set_content(toolbarView);
        dialog.present();
    }
}
