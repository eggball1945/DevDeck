import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const ICON_OPTIONS = [
    {id: 'apache', label: 'Apache', file: 'apache-symbolic.svg'},
    {id: 'nginx', label: 'Nginx', file: 'nginx-symbolic.svg'},
    {id: 'mysql', label: 'MySQL', file: 'mysql-symbolic.svg'},
    {id: 'mariadb', label: 'MariaDB', file: 'mariadb-symbolic.svg'},
    {id: 'postgresql', label: 'PostgreSQL', file: 'postgresql-symbolic.svg'},
    {id: 'docker', label: 'Docker', file: 'docker-symbolic.svg'},
    {id: 'redis', label: 'Redis', file: 'redis-symbolic.svg'},
    {id: 'mongodb', label: 'MongoDB', file: 'mongodb-symbolic.svg'},
    {id: 'php', label: 'PHP', file: 'php-symbolic.svg'},
    {id: 'nodejs', label: 'Node.js', file: 'nodejs-symbolic.svg'},
    {id: 'python', label: 'Python', file: 'python-symbolic.svg'},
    {id: 'ssh', label: 'SSH / Terminal', file: 'ssh-symbolic.svg'},
    {id: 'server', label: 'Generic Server', file: 'server-generic-symbolic.svg'},
    {id: 'initials', label: 'Inisial Otomatis (contoh: OL, CA)', file: null},
    {id: 'custom-file', label: 'Custom File (.svg / .png)', file: null},
    {id: 'system-icon', label: 'Ikon Tema Sistem (Icon Name)', file: null},
];

export const SERVICE_TYPES = [
    {id: 'systemd', label: 'Systemd Service (System)'},
    {id: 'systemd-user', label: 'Systemd Service (User)'},
    {id: 'docker-container', label: 'Docker Container'},
    {id: 'custom', label: 'Custom Command'},
];

export const DEFAULT_SERVICES = [
    {id: 'apache2', name: 'Apache', type: 'systemd', target: 'apache2.service', icon: 'apache', enabled: true},
    {id: 'nginx', name: 'Nginx', type: 'systemd', target: 'nginx.service', icon: 'nginx', enabled: true},
    {id: 'mysql', name: 'MySQL', type: 'systemd', target: 'mysql.service', icon: 'mysql', enabled: true},
    {id: 'mariadb', name: 'MariaDB', type: 'systemd', target: 'mariadb.service', icon: 'mariadb', enabled: true},
    {id: 'postgresql', name: 'PostgreSQL', type: 'systemd', target: 'postgresql.service', icon: 'postgresql', enabled: true},
    {id: 'docker', name: 'Docker', type: 'systemd', target: 'docker.service', icon: 'docker', enabled: true},
    {id: 'redis', name: 'Redis', type: 'systemd', target: 'redis-server.service', icon: 'redis', enabled: true},
    {id: 'mongodb', name: 'MongoDB', type: 'systemd', target: 'mongod.service', icon: 'mongodb', enabled: true},
    {id: 'ssh', name: 'SSH Server', type: 'systemd', target: 'ssh.service', icon: 'ssh', enabled: false},
];

const KNOWN_SYSTEMD_CATALOG = [
    {pattern: /^apache2\.service$/, name: 'Apache', icon: 'apache', group: 'apache'},
    {pattern: /^httpd\.service$/, name: 'Apache (httpd)', icon: 'apache', group: 'apache'},
    {pattern: /^nginx\.service$/, name: 'Nginx', icon: 'nginx', group: 'nginx'},
    {pattern: /^caddy\.service$/, name: 'Caddy', icon: 'initials', group: 'caddy'},
    {pattern: /^mysql\.service$/, name: 'MySQL', icon: 'mysql', group: 'mysql'},
    {pattern: /^mysqld\.service$/, name: 'MySQL', icon: 'mysql', group: 'mysql'},
    {pattern: /^mariadb\.service$/, name: 'MariaDB', icon: 'mariadb', group: 'mariadb'},
    {pattern: /^postgresql\.service$/, name: 'PostgreSQL', icon: 'postgresql', group: 'postgresql'},
    {pattern: /^docker\.service$/, name: 'Docker', icon: 'docker', group: 'docker'},
    {pattern: /^podman\.service$/, name: 'Podman', icon: 'docker', group: 'podman'},
    {pattern: /^redis-server\.service$/, name: 'Redis', icon: 'redis', group: 'redis'},
    {pattern: /^valkey\.service$/, name: 'Valkey', icon: 'redis', group: 'valkey'},
    {pattern: /^mongod\.service$/, name: 'MongoDB', icon: 'mongodb', group: 'mongodb'},
    {pattern: /^mongodb\.service$/, name: 'MongoDB', icon: 'mongodb', group: 'mongodb'},
    {pattern: /^php[\d.]*-fpm\.service$/, name: 'PHP-FPM', icon: 'php', group: null},
    {pattern: /^memcached\.service$/, name: 'Memcached', icon: 'initials', group: 'memcached'},
    {pattern: /^rabbitmq-server\.service$/, name: 'RabbitMQ', icon: 'initials', group: 'rabbitmq'},
    {pattern: /^elasticsearch\.service$/, name: 'Elasticsearch', icon: 'initials', group: 'elasticsearch'},
    {pattern: /^minio\.service$/, name: 'MinIO', icon: 'initials', group: 'minio'},
    {pattern: /^ollama\.service$/, name: 'Ollama', icon: 'initials', group: 'ollama'},
    {pattern: /^ssh\.service$/, name: 'SSH Server', icon: 'ssh', group: 'ssh'},
    {pattern: /^sshd\.service$/, name: 'SSH Server', icon: 'ssh', group: 'ssh'},
];

export function getServiceInitials(name) {
    const clean = String(name || '').trim();
    if (!clean)
        return 'SV';
    const words = clean.split(/[\s\-_./]+/).filter(Boolean);
    if (words.length >= 2)
        return (words[0][0] + words[1][0]).toUpperCase();
    const alnum = clean.replace(/[^a-zA-Z0-9]/g, '');
    if (alnum.length >= 2)
        return alnum.slice(0, 2).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
}

export function getIconFilePath(extensionPath, iconId) {
    const found = ICON_OPTIONS.find(opt => opt.id === iconId && opt.file);
    const file = found ? found.file : 'server-generic-symbolic.svg';
    return GLib.build_filenamev([extensionPath, 'icons', file]);
}

export function getServiceGIcon(extensionPath, iconId) {
    const path = getIconFilePath(extensionPath, iconId);
    return Gio.icon_new_for_string(path);
}

export function getServiceIconSpec(extensionPath, service) {
    const iconId = service?.icon || 'initials';
    const customIcon = String(service?.customIcon || '').trim();

    if (iconId === 'initials')
        return {kind: 'initials', text: getServiceInitials(service?.name)};

    if (iconId === 'custom-file') {
        if (customIcon) {
            const file = Gio.File.new_for_path(customIcon);
            if (file.query_exists(null))
                return {kind: 'gicon', gicon: Gio.FileIcon.new(file)};
        }
        return {kind: 'initials', text: getServiceInitials(service?.name)};
    }

    if (iconId === 'system-icon') {
        if (customIcon)
            return {kind: 'gicon', gicon: Gio.ThemedIcon.new(customIcon)};
        return {kind: 'initials', text: getServiceInitials(service?.name)};
    }

    const found = ICON_OPTIONS.find(opt => opt.id === iconId && opt.file);
    if (found)
        return {kind: 'gicon', gicon: getServiceGIcon(extensionPath, found.id)};

    return {kind: 'initials', text: getServiceInitials(service?.name)};
}

export function normalizeUnitName(target) {
    const clean = (target || '').trim();
    if (!clean)
        return '';
    return clean.includes('.') ? clean : `${clean}.service`;
}

export function normalizeService(raw, index = 0) {
    const id = (raw?.id && String(raw.id).trim()) || `svc-${Date.now()}-${index}`;
    const type = SERVICE_TYPES.some(t => t.id === raw?.type) ? raw.type : 'systemd';
    const icon = ICON_OPTIONS.some(i => i.id === raw?.icon) ? raw.icon : 'initials';

    return {
        id,
        name: String(raw?.name || 'Service').trim(),
        type,
        target: String(raw?.target || '').trim(),
        icon,
        customIcon: String(raw?.customIcon || '').trim(),
        enabled: raw?.enabled !== false,
        startCmd: String(raw?.startCmd || '').trim(),
        stopCmd: String(raw?.stopCmd || '').trim(),
        pauseCmd: String(raw?.pauseCmd || '').trim(),
        resumeCmd: String(raw?.resumeCmd || '').trim(),
        statusCmd: String(raw?.statusCmd || '').trim(),
        processPattern: String(raw?.processPattern || '').trim(),
    };
}

export function loadServices(settings) {
    const rawJson = settings.get_string('services-json');
    if (!rawJson || !rawJson.trim())
        return DEFAULT_SERVICES.map((s, idx) => normalizeService(s, idx));

    try {
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed))
            return parsed.map((s, idx) => normalizeService(s, idx));
    } catch (e) {
        console.error(`[LocalDevServers] Failed to parse services-json: ${e.message}`);
    }

    return DEFAULT_SERVICES.map((s, idx) => normalizeService(s, idx));
}

export function saveServices(settings, services) {
    const clean = services.map((s, idx) => normalizeService(s, idx));
    settings.set_string('services-json', JSON.stringify(clean));
}

export function execAsync(argv, cancellable = null) {
    return new Promise(resolve => {
        try {
            const proc = Gio.Subprocess.new(
                argv,
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
            );
            proc.communicate_utf8_async(null, cancellable, (source, res) => {
                try {
                    const [, stdout, stderr] = source.communicate_utf8_finish(res);
                    const exitStatus = source.get_exit_status();
                    resolve({
                        ok: source.get_successful(),
                        exitStatus,
                        stdout: stdout || '',
                        stderr: stderr || '',
                    });
                } catch (e) {
                    resolve({
                        ok: false,
                        exitStatus: -1,
                        stdout: '',
                        stderr: e.message || String(e),
                    });
                }
            });
        } catch (e) {
            resolve({
                ok: false,
                exitStatus: -1,
                stdout: '',
                stderr: e.message || String(e),
            });
        }
    });
}

function parseSystemdStanza(stanza) {
    const props = {};
    for (const line of stanza.split('\n')) {
        const eq = line.indexOf('=');
        if (eq > 0)
            props[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }

    const loadState = props.LoadState || '';
    const activeState = props.ActiveState || '';
    const subState = props.SubState || '';
    const freezerState = props.FreezerState || '';

    if (loadState === 'not-found' || loadState === 'masked') {
        return {
            state: 'not-installed',
            installed: false,
            detail: loadState,
        };
    }

    if (activeState === 'active' && (freezerState === 'frozen' || freezerState === 'freezing')) {
        return {
            state: 'paused',
            installed: true,
            detail: 'frozen',
        };
    }

    if (activeState === 'active') {
        return {
            state: 'running',
            installed: true,
            detail: subState || 'active',
        };
    }

    if (activeState === 'activating' || activeState === 'reloading') {
        return {
            state: 'starting',
            installed: true,
            detail: activeState,
        };
    }

    if (activeState === 'deactivating') {
        return {
            state: 'stopping',
            installed: true,
            detail: activeState,
        };
    }

    return {
        state: 'stopped',
        installed: true,
        detail: subState || activeState || 'inactive',
    };
}

async function pollSystemdGroup(services, isUser, cancellable) {
    const result = new Map();
    if (services.length === 0)
        return result;

    const units = services.map(s => normalizeUnitName(s.target));
    const argv = isUser
        ? ['systemctl', '--user', 'show', '--no-pager', '--property=Id,LoadState,ActiveState,SubState,FreezerState', ...units]
        : ['systemctl', 'show', '--no-pager', '--property=Id,LoadState,ActiveState,SubState,FreezerState', ...units];

    const res = await execAsync(argv, cancellable);
    if (!res.stdout.trim()) {
        for (const svc of services)
            result.set(svc.id, {state: 'stopped', installed: true, detail: 'unavailable'});
        return result;
    }

    const stanzas = res.stdout.trim().split(/\n\n+/);
    for (let i = 0; i < services.length; i++) {
        const svc = services[i];
        const stanza = stanzas[i];
        if (stanza)
            result.set(svc.id, parseSystemdStanza(stanza));
        else
            result.set(svc.id, {state: 'not-installed', installed: false, detail: 'not-found'});
    }
    return result;
}

async function pollDockerContainers(services, cancellable) {
    const result = new Map();
    if (services.length === 0)
        return result;

    const res = await execAsync(['docker', 'ps', '-a', '--format', '{{.Names}}\t{{.State}}'], cancellable);
    if (!res.ok) {
        for (const svc of services)
            result.set(svc.id, {state: 'stopped', installed: true, detail: 'docker offline'});
        return result;
    }

    const containerStates = new Map();
    for (const line of res.stdout.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        const [name, state] = trimmed.split('\t');
        if (name)
            containerStates.set(name.trim(), (state || '').trim().toLowerCase());
    }

    for (const svc of services) {
        const rawState = containerStates.get(svc.target.trim());
        if (!rawState) {
            result.set(svc.id, {state: 'not-installed', installed: false, detail: 'container not found'});
        } else if (rawState === 'running') {
            result.set(svc.id, {state: 'running', installed: true, detail: 'running'});
        } else if (rawState === 'paused') {
            result.set(svc.id, {state: 'paused', installed: true, detail: 'paused'});
        } else if (rawState === 'restarting') {
            result.set(svc.id, {state: 'starting', installed: true, detail: 'restarting'});
        } else {
            result.set(svc.id, {state: 'stopped', installed: true, detail: rawState});
        }
    }

    return result;
}

async function pollCustomServices(services, cancellable) {
    const result = new Map();
    if (services.length === 0)
        return result;

    const patternServices = services.filter(s => s.processPattern);
    let processLines = [];

    if (patternServices.length > 0) {
        const psRes = await execAsync(['ps', '-eo', 'stat=,args='], cancellable);
        if (psRes.ok) {
            processLines = psRes.stdout.split('\n').map(line => {
                const trimmed = line.trim();
                const spaceIdx = trimmed.search(/\s/);
                if (spaceIdx === -1)
                    return {stat: trimmed, args: ''};
                return {
                    stat: trimmed.slice(0, spaceIdx),
                    args: trimmed.slice(spaceIdx + 1).trim(),
                };
            }).filter(item => item.args.length > 0);
        }
    }

    await Promise.all(services.map(async svc => {
        if (svc.processPattern) {
            const needle = svc.processPattern.toLowerCase();
            const matched = processLines.filter(p =>
                p.args.toLowerCase().includes(needle) &&
                !p.args.includes('ps -eo stat=,args=')
            );
            if (matched.length === 0) {
                result.set(svc.id, {state: 'stopped', installed: true, detail: 'stopped'});
            } else {
                const allPaused = matched.every(p => p.stat.includes('T'));
                result.set(svc.id, {
                    state: allPaused ? 'paused' : 'running',
                    installed: true,
                    detail: allPaused ? 'paused (SIGSTOP)' : 'running',
                });
            }
            return;
        }

        if (svc.statusCmd) {
            const stRes = await execAsync(['sh', '-c', svc.statusCmd], cancellable);
            result.set(svc.id, {
                state: stRes.ok ? 'running' : 'stopped',
                installed: true,
                detail: stRes.ok ? 'running' : 'stopped',
            });
            return;
        }

        result.set(svc.id, {state: 'stopped', installed: true, detail: 'no status check'});
    }));

    return result;
}

export async function pollAllServices(services, cancellable = null) {
    const enabled = services.filter(s => s.enabled);
    const sysGroup = enabled.filter(s => s.type === 'systemd' && s.target);
    const userGroup = enabled.filter(s => s.type === 'systemd-user' && s.target);
    const dockerGroup = enabled.filter(s => s.type === 'docker-container' && s.target);
    const customGroup = enabled.filter(s => s.type === 'custom');

    const maps = await Promise.all([
        pollSystemdGroup(sysGroup, false, cancellable),
        pollSystemdGroup(userGroup, true, cancellable),
        pollDockerContainers(dockerGroup, cancellable),
        pollCustomServices(customGroup, cancellable),
    ]);

    const combined = new Map();
    for (const m of maps) {
        for (const [k, v] of m.entries())
            combined.set(k, v);
    }
    return combined;
}

function getSystemdStopUnits(unit) {
    if (unit === 'docker.service')
        return ['docker.service', 'docker.socket'];
    return [unit];
}

export async function performServiceAction(service, action, currentState, cancellable = null) {
    if (service.type === 'systemd' || service.type === 'systemd-user') {
        const isUser = service.type === 'systemd-user';
        const unit = normalizeUnitName(service.target);
        if (!unit)
            return {ok: false, stderr: 'Unit name is empty'};

        const prefix = isUser ? ['systemctl', '--user'] : ['pkexec', 'systemctl'];

        if (action === 'start') {
            const subCmd = currentState === 'paused' ? 'thaw' : 'start';
            return execAsync([...prefix, subCmd, unit], cancellable);
        }

        if (action === 'pause') {
            const subCmd = currentState === 'paused' ? 'thaw' : 'freeze';
            return execAsync([...prefix, subCmd, unit], cancellable);
        }

        if (action === 'stop') {
            const stopUnits = getSystemdStopUnits(unit);
            if (currentState === 'paused') {
                const script = isUser
                    ? 'systemctl --user thaw "$1" >/dev/null 2>&1; shift; systemctl --user stop "$@"'
                    : 'systemctl thaw "$1" >/dev/null 2>&1; shift; systemctl stop "$@"';
                const argv = isUser
                    ? ['sh', '-c', script, '_', unit, ...stopUnits]
                    : ['pkexec', 'sh', '-c', script, '_', unit, ...stopUnits];
                return execAsync(argv, cancellable);
            }
            return execAsync([...prefix, 'stop', ...stopUnits], cancellable);
        }
    }

    if (service.type === 'docker-container') {
        const name = service.target.trim();
        if (!name)
            return {ok: false, stderr: 'Container name is empty'};

        if (action === 'start') {
            const cmd = currentState === 'paused' ? 'unpause' : 'start';
            return execAsync(['docker', cmd, name], cancellable);
        }

        if (action === 'pause') {
            const cmd = currentState === 'paused' ? 'unpause' : 'pause';
            return execAsync(['docker', cmd, name], cancellable);
        }

        if (action === 'stop') {
            if (currentState === 'paused') {
                return execAsync(
                    ['sh', '-c', 'docker unpause "$1" >/dev/null 2>&1; docker stop "$1"', '_', name],
                    cancellable
                );
            }
            return execAsync(['docker', 'stop', name], cancellable);
        }
    }

    if (service.type === 'custom') {
        if (action === 'start') {
            if (currentState === 'paused') {
                if (service.resumeCmd)
                    return execAsync(['sh', '-c', service.resumeCmd], cancellable);
                if (service.processPattern)
                    return execAsync(['pkill', '-CONT', '-f', service.processPattern], cancellable);
            }
            if (service.startCmd)
                return execAsync(['sh', '-c', `(${service.startCmd}) >/dev/null 2>&1 &`], cancellable);
            return {ok: false, stderr: 'Start command is empty'};
        }

        if (action === 'pause') {
            if (currentState === 'paused') {
                if (service.resumeCmd)
                    return execAsync(['sh', '-c', service.resumeCmd], cancellable);
                if (service.processPattern)
                    return execAsync(['pkill', '-CONT', '-f', service.processPattern], cancellable);
            } else {
                if (service.pauseCmd)
                    return execAsync(['sh', '-c', service.pauseCmd], cancellable);
                if (service.processPattern)
                    return execAsync(['pkill', '-STOP', '-f', service.processPattern], cancellable);
            }
            return {ok: false, stderr: 'Pause requires pause command or process pattern'};
        }

        if (action === 'stop') {
            if (currentState === 'paused' && service.processPattern)
                await execAsync(['pkill', '-CONT', '-f', service.processPattern], cancellable);
            if (service.stopCmd)
                return execAsync(['sh', '-c', service.stopCmd], cancellable);
            if (service.processPattern)
                return execAsync(['pkill', '-TERM', '-f', service.processPattern], cancellable);
            return {ok: false, stderr: 'Stop command is empty'};
        }
    }

    return {ok: false, stderr: 'Unsupported action'};
}

export async function performBulkAction(services, statusMap, action, cancellable = null) {
    const sysStartUnits = [];
    const sysThawUnits = [];
    const sysFreezeUnits = [];
    const sysStopUnits = [];
    const sysThawBeforeStop = [];
    const otherCalls = [];

    for (const svc of services) {
        if (!svc.enabled)
            continue;
        const info = statusMap.get(svc.id);
        if (!info || info.state === 'not-installed')
            continue;

        const state = info.state;

        if (svc.type === 'systemd') {
            const unit = normalizeUnitName(svc.target);
            if (!unit)
                continue;

            if (action === 'start') {
                if (state === 'paused')
                    sysThawUnits.push(unit);
                else if (state === 'stopped')
                    sysStartUnits.push(unit);
            } else if (action === 'pause') {
                if (state === 'running')
                    sysFreezeUnits.push(unit);
            } else if (action === 'stop') {
                if (state === 'paused')
                    sysThawBeforeStop.push(unit);
                if (state === 'running' || state === 'paused')
                    sysStopUnits.push(...getSystemdStopUnits(unit));
            }
        } else {
            if (action === 'start' && (state === 'stopped' || state === 'paused'))
                otherCalls.push(performServiceAction(svc, 'start', state, cancellable));
            else if (action === 'pause' && state === 'running')
                otherCalls.push(performServiceAction(svc, 'pause', state, cancellable));
            else if (action === 'stop' && (state === 'running' || state === 'paused'))
                otherCalls.push(performServiceAction(svc, 'stop', state, cancellable));
        }
    }

    const tasks = [...otherCalls];

    // Batch all system-level systemd actions into a SINGLE pkexec prompt
    if (action === 'start' && (sysStartUnits.length > 0 || sysThawUnits.length > 0)) {
        if (sysStartUnits.length > 0 && sysThawUnits.length === 0) {
            tasks.push(execAsync(['pkexec', 'systemctl', 'start', ...sysStartUnits], cancellable));
        } else if (sysThawUnits.length > 0 && sysStartUnits.length === 0) {
            tasks.push(execAsync(['pkexec', 'systemctl', 'thaw', ...sysThawUnits], cancellable));
        } else {
            const thawCount = String(sysThawUnits.length);
            const script = 'n="$1"; shift; i=0; while [ "$i" -lt "$n" ]; do systemctl thaw "$1" >/dev/null 2>&1; shift; i=$((i+1)); done; [ "$#" -gt 0 ] && systemctl start "$@"';
            tasks.push(execAsync(['pkexec', 'sh', '-c', script, '_', thawCount, ...sysThawUnits, ...sysStartUnits], cancellable));
        }
    } else if (action === 'pause' && sysFreezeUnits.length > 0) {
        tasks.push(execAsync(['pkexec', 'systemctl', 'freeze', ...sysFreezeUnits], cancellable));
    } else if (action === 'stop' && sysStopUnits.length > 0) {
        const uniqueStop = [...new Set(sysStopUnits)];
        if (sysThawBeforeStop.length > 0) {
            const thawCount = String(sysThawBeforeStop.length);
            const script = 'n="$1"; shift; i=0; while [ "$i" -lt "$n" ]; do systemctl thaw "$1" >/dev/null 2>&1; shift; i=$((i+1)); done; [ "$#" -gt 0 ] && systemctl stop "$@"';
            tasks.push(execAsync(['pkexec', 'sh', '-c', script, '_', thawCount, ...sysThawBeforeStop, ...uniqueStop], cancellable));
        } else {
            tasks.push(execAsync(['pkexec', 'systemctl', 'stop', ...uniqueStop], cancellable));
        }
    }

    await Promise.allSettled(tasks);
}

export async function autoDetectServices(existingServices, cancellable = null) {
    const existingKeys = new Set(
        existingServices.map(s => `${s.type}:${s.type.startsWith('systemd') ? normalizeUnitName(s.target) : s.target}`)
    );

    const discovered = [];
    const dirs = ['/lib/systemd/system', '/usr/lib/systemd/system', '/etc/systemd/system'];
    const foundUnits = new Set();

    for (const dirPath of dirs) {
        try {
            const dir = Gio.File.new_for_path(dirPath);
            if (!dir.query_exists(null))
                continue;
            const enumerator = dir.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
            let info;
            while ((info = enumerator.next_file(null)) !== null) {
                const name = info.get_name();
                if (name.endsWith('.service') && !name.includes('@'))
                    foundUnits.add(name);
            }
            enumerator.close(null);
        } catch (_e) {
            // Skip unreadable directory
        }
    }

    const existingGroups = new Set();
    for (const s of existingServices) {
        if (s.type === 'systemd') {
            const unit = normalizeUnitName(s.target);
            const m = KNOWN_SYSTEMD_CATALOG.find(item => item.pattern.test(unit));
            if (m?.group)
                existingGroups.add(m.group);
        }
    }

    for (const unit of [...foundUnits].sort()) {
        const match = KNOWN_SYSTEMD_CATALOG.find(item => item.pattern.test(unit));
        if (!match)
            continue;
        const key = `systemd:${unit}`;
        if (existingKeys.has(key))
            continue;
        if (match.group && existingGroups.has(match.group))
            continue;
        existingKeys.add(key);
        if (match.group)
            existingGroups.add(match.group);

        let displayName = match.name;
        if (unit.startsWith('php') && unit.endsWith('-fpm.service'))
            displayName = unit.replace('.service', '').toUpperCase();

        discovered.push(normalizeService({
            id: `auto-${unit.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
            name: displayName,
            type: 'systemd',
            target: unit,
            icon: match.icon,
            enabled: true,
        }));
    }

    // Also discover Docker containers if Docker daemon is reachable
    const dockerRes = await execAsync(['docker', 'ps', '-a', '--format', '{{.Names}}\t{{.Image}}'], cancellable);
    if (dockerRes.ok && dockerRes.stdout.trim()) {
        for (const line of dockerRes.stdout.trim().split('\n')) {
            const [name, image] = line.split('\t');
            if (!name)
                continue;
            const cleanName = name.trim();
            const key = `docker-container:${cleanName}`;
            if (existingKeys.has(key))
                continue;
            existingKeys.add(key);

            const imgLower = (image || cleanName).toLowerCase();
            let icon = 'docker';
            if (imgLower.includes('mysql'))
                icon = 'mysql';
            else if (imgLower.includes('mariadb'))
                icon = 'mariadb';
            else if (imgLower.includes('postgres'))
                icon = 'postgresql';
            else if (imgLower.includes('redis'))
                icon = 'redis';
            else if (imgLower.includes('mongo'))
                icon = 'mongodb';
            else if (imgLower.includes('nginx'))
                icon = 'nginx';
            else if (imgLower.includes('apache') || imgLower.includes('httpd'))
                icon = 'apache';
            else if (imgLower.includes('php'))
                icon = 'php';
            else if (imgLower.includes('node'))
                icon = 'nodejs';
            else if (imgLower.includes('python'))
                icon = 'python';

            discovered.push(normalizeService({
                id: `docker-${cleanName.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
                name: `${cleanName}`,
                type: 'docker-container',
                target: cleanName,
                icon,
                enabled: true,
            }));
        }
    }

    return discovered;
}
