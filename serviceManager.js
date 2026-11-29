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

const DOCKER_IMAGE_ICONS = [
    ['mysql', 'mysql'],
    ['mariadb', 'mariadb'],
    ['postgres', 'postgresql'],
    ['redis', 'redis'],
    ['mongo', 'mongodb'],
    ['nginx', 'nginx'],
    ['apache', 'apache'],
    ['httpd', 'apache'],
    ['php', 'php'],
    ['node', 'nodejs'],
    ['python', 'python'],
];

const SYSTEMD_THAW_THEN_CMD_SCRIPT =
    'action="$1"; n="$2"; shift 2; i=0; ' +
    'while [ "$i" -lt "$n" ]; do systemctl thaw -- "$1" >/dev/null 2>&1; shift; i=$((i+1)); done; ' +
    '[ "$#" -gt 0 ] && systemctl "$action" -- "$@"';

export function getServiceInitials(name) {
    const clean = String(name || '').trim();
    if (!clean)
        return 'SV';
    const words = clean.split(/[\s\-_./]+/).filter(Boolean);
    if (words.length >= 2)
        return (words[0][0] + words[1][0]).toUpperCase();
    const alnum = clean.replace(/[^a-zA-Z0-9]/g, '');
    return (alnum.length >= 2 ? alnum : clean).slice(0, 2).toUpperCase();
}

export function getServiceIconSpec(extensionPath, service) {
    const iconId = service?.icon || 'initials';
    const customIcon = String(service?.customIcon || '').trim();

    if (iconId === 'custom-file' && customIcon) {
        const file = Gio.File.new_for_path(customIcon);
        if (file.query_exists(null))
            return {kind: 'gicon', gicon: Gio.FileIcon.new(file)};
    } else if (iconId === 'system-icon' && customIcon) {
        return {kind: 'gicon', gicon: Gio.ThemedIcon.new(customIcon)};
    } else {
        const found = ICON_OPTIONS.find(opt => opt.id === iconId && opt.file);
        if (found) {
            const path = GLib.build_filenamev([extensionPath, 'icons', found.file]);
            return {kind: 'gicon', gicon: Gio.icon_new_for_string(path)};
        }
    }

    return {kind: 'initials', text: getServiceInitials(service?.name)};
}

function normalizeUnitName(target) {
    const clean = (target || '').trim();
    if (!clean)
        return '';
    return clean.includes('.') ? clean : `${clean}.service`;
}

export function normalizeService(raw, index = 0) {
    const str = val => String(val || '').trim();
    return {
        id: str(raw?.id) || `svc-${Date.now()}-${index}`,
        name: str(raw?.name) || 'Service',
        type: SERVICE_TYPES.some(t => t.id === raw?.type) ? raw.type : 'systemd',
        target: str(raw?.target),
        icon: ICON_OPTIONS.some(i => i.id === raw?.icon) ? raw.icon : 'initials',
        customIcon: str(raw?.customIcon),
        enabled: raw?.enabled !== false,
        startCmd: str(raw?.startCmd),
        stopCmd: str(raw?.stopCmd),
        pauseCmd: str(raw?.pauseCmd),
        resumeCmd: str(raw?.resumeCmd),
        statusCmd: str(raw?.statusCmd),
        processPattern: str(raw?.processPattern),
    };
}

export function loadServices(settings) {
    const rawJson = settings.get_string('services-json');
    if (rawJson?.trim()) {
        try {
            const parsed = JSON.parse(rawJson);
            if (Array.isArray(parsed))
                return parsed.map((s, idx) => normalizeService(s, idx));
        } catch (e) {
            console.error(`[DevDeck] Failed to parse services-json: ${e.message}`);
        }
    }
    return DEFAULT_SERVICES.map((s, idx) => normalizeService(s, idx));
}

export function saveServices(settings, services) {
    settings.set_string('services-json', JSON.stringify(services.map((s, idx) => normalizeService(s, idx))));
}

function execAsync(argv, cancellable = null) {
    return new Promise(resolve => {
        try {
            const proc = Gio.Subprocess.new(
                argv,
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
            );
            proc.communicate_utf8_async(null, cancellable, (source, res) => {
                try {
                    const [, stdout, stderr] = source.communicate_utf8_finish(res);
                    resolve({ok: source.get_successful(), stdout: stdout || '', stderr: stderr || ''});
                } catch (e) {
                    resolve({ok: false, stdout: '', stderr: e.message || String(e)});
                }
            });
        } catch (e) {
            resolve({ok: false, stdout: '', stderr: e.message || String(e)});
        }
    });
}

function parseSystemdState(stanza) {
    const props = {};
    for (const line of stanza.split('\n')) {
        const eq = line.indexOf('=');
        if (eq > 0)
            props[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }

    const {LoadState: load, ActiveState: active, FreezerState: freezer} = props;
    if (load === 'not-found' || load === 'masked')
        return 'not-installed';
    if (active === 'active' && (freezer === 'frozen' || freezer === 'freezing'))
        return 'paused';
    if (active === 'active')
        return 'running';
    if (active === 'activating' || active === 'reloading')
        return 'starting';
    if (active === 'deactivating')
        return 'stopping';
    return 'stopped';
}

async function pollSystemdGroup(services, isUser, cancellable) {
    const result = new Map();
    if (services.length === 0)
        return result;

    const units = services.map(s => normalizeUnitName(s.target));
    const base = isUser ? ['systemctl', '--user'] : ['systemctl'];
    const res = await execAsync(
        [...base, 'show', '--no-pager', '--property=LoadState,ActiveState,FreezerState', '--', ...units],
        cancellable
    );

    if (!res.stdout.trim()) {
        services.forEach(s => result.set(s.id, 'stopped'));
        return result;
    }

    const stanzas = res.stdout.trim().split(/\n\n+/);
    services.forEach((svc, i) => {
        result.set(svc.id, stanzas[i] ? parseSystemdState(stanzas[i]) : 'not-installed');
    });
    return result;
}

async function pollDockerContainers(services, cancellable) {
    const result = new Map();
    if (services.length === 0)
        return result;

    const res = await execAsync(['docker', 'ps', '-a', '--format', '{{.Names}}\t{{.State}}'], cancellable);
    if (!res.ok) {
        services.forEach(s => result.set(s.id, 'stopped'));
        return result;
    }

    const states = new Map();
    for (const line of res.stdout.split('\n')) {
        const [name, state] = line.trim().split('\t');
        if (name)
            states.set(name.trim(), (state || '').trim().toLowerCase());
    }

    const dockerStateMap = {running: 'running', paused: 'paused', restarting: 'starting'};
    for (const svc of services) {
        const raw = states.get(svc.target);
        result.set(svc.id, raw ? (dockerStateMap[raw] || 'stopped') : 'not-installed');
    }
    return result;
}

async function pollCustomServices(services, cancellable) {
    const result = new Map();
    if (services.length === 0)
        return result;

    let processLines = [];
    if (services.some(s => s.processPattern)) {
        const psRes = await execAsync(['ps', '-eo', 'stat=,args='], cancellable);
        if (psRes.ok) {
            processLines = psRes.stdout.split('\n').map(line => {
                const trimmed = line.trim();
                const idx = trimmed.search(/\s/);
                return idx === -1 ? null : {stat: trimmed.slice(0, idx), args: trimmed.slice(idx + 1).trim()};
            }).filter(item => item && item.args && !item.args.includes('ps -eo stat=,args='));
        }
    }

    await Promise.all(services.map(async svc => {
        if (svc.processPattern) {
            const needle = svc.processPattern.toLowerCase();
            const matched = processLines.filter(p => p.args.toLowerCase().includes(needle));
            if (matched.length === 0)
                result.set(svc.id, 'stopped');
            else
                result.set(svc.id, matched.every(p => p.stat.includes('T')) ? 'paused' : 'running');
            return;
        }
        if (svc.statusCmd) {
            const stRes = await execAsync(['sh', '-c', svc.statusCmd], cancellable);
            result.set(svc.id, stRes.ok ? 'running' : 'stopped');
            return;
        }
        result.set(svc.id, 'stopped');
    }));

    return result;
}

export async function pollAllServices(services, cancellable = null) {
    const enabled = services.filter(s => s.enabled);
    const maps = await Promise.all([
        pollSystemdGroup(enabled.filter(s => s.type === 'systemd' && s.target), false, cancellable),
        pollSystemdGroup(enabled.filter(s => s.type === 'systemd-user' && s.target), true, cancellable),
        pollDockerContainers(enabled.filter(s => s.type === 'docker-container' && s.target), cancellable),
        pollCustomServices(enabled.filter(s => s.type === 'custom'), cancellable),
    ]);

    const combined = new Map();
    for (const m of maps) {
        for (const [k, v] of m)
            combined.set(k, v);
    }
    return combined;
}

function getSystemdStopUnits(unit) {
    // Stopping docker.socket prevents socket activation from silently respawning docker.service
    return unit === 'docker.service' ? ['docker.service', 'docker.socket'] : [unit];
}

function runCustomResume(service, cancellable) {
    if (service.resumeCmd)
        return execAsync(['sh', '-c', service.resumeCmd], cancellable);
    if (service.processPattern)
        return execAsync(['pkill', '-CONT', '-f', '--', service.processPattern], cancellable);
    return Promise.resolve({ok: false, stderr: 'Resume requires resume command or process pattern'});
}

export async function performServiceAction(service, action, currentState, cancellable = null) {
    if (service.type === 'systemd' || service.type === 'systemd-user') {
        const isUser = service.type === 'systemd-user';
        const unit = normalizeUnitName(service.target);
        if (!unit)
            return {ok: false, stderr: 'Unit name is empty'};

        const prefix = isUser ? ['systemctl', '--user'] : ['pkexec', 'systemctl'];

        if (action === 'start')
            return execAsync([...prefix, currentState === 'paused' ? 'thaw' : 'start', '--', unit], cancellable);

        if (action === 'pause')
            return execAsync([...prefix, currentState === 'paused' ? 'thaw' : 'freeze', '--', unit], cancellable);

        if (action === 'stop') {
            const stopUnits = getSystemdStopUnits(unit);
            if (currentState === 'paused') {
                const script = isUser
                    ? 'systemctl --user thaw -- "$1" >/dev/null 2>&1; shift; systemctl --user stop -- "$@"'
                    : 'systemctl thaw -- "$1" >/dev/null 2>&1; shift; systemctl stop -- "$@"';
                const runner = isUser ? ['sh', '-c', script, '_'] : ['pkexec', 'sh', '-c', script, '_'];
                return execAsync([...runner, unit, ...stopUnits], cancellable);
            }
            return execAsync([...prefix, 'stop', '--', ...stopUnits], cancellable);
        }
    }

    if (service.type === 'docker-container') {
        const name = service.target;
        if (!name)
            return {ok: false, stderr: 'Container name is empty'};

        if (action === 'start')
            return execAsync(['docker', currentState === 'paused' ? 'unpause' : 'start', '--', name], cancellable);
        if (action === 'pause')
            return execAsync(['docker', currentState === 'paused' ? 'unpause' : 'pause', '--', name], cancellable);
        if (action === 'stop') {
            if (currentState === 'paused') {
                return execAsync(
                    ['sh', '-c', 'docker unpause -- "$1" >/dev/null 2>&1; docker stop -- "$1"', '_', name],
                    cancellable
                );
            }
            return execAsync(['docker', 'stop', '--', name], cancellable);
        }
    }

    if (service.type === 'custom') {
        if (action === 'start') {
            if (currentState === 'paused')
                return runCustomResume(service, cancellable);
            if (service.startCmd)
                return execAsync(['sh', '-c', `(${service.startCmd}) >/dev/null 2>&1 &`], cancellable);
            return {ok: false, stderr: 'Start command is empty'};
        }

        if (action === 'pause') {
            if (currentState === 'paused')
                return runCustomResume(service, cancellable);
            if (service.pauseCmd)
                return execAsync(['sh', '-c', service.pauseCmd], cancellable);
            if (service.processPattern)
                return execAsync(['pkill', '-STOP', '-f', '--', service.processPattern], cancellable);
            return {ok: false, stderr: 'Pause requires pause command or process pattern'};
        }

        if (action === 'stop') {
            if (currentState === 'paused' && service.processPattern)
                await execAsync(['pkill', '-CONT', '-f', '--', service.processPattern], cancellable);
            if (service.stopCmd)
                return execAsync(['sh', '-c', service.stopCmd], cancellable);
            if (service.processPattern)
                return execAsync(['pkill', '-TERM', '-f', '--', service.processPattern], cancellable);
            return {ok: false, stderr: 'Stop command is empty'};
        }
    }

    return {ok: false, stderr: 'Unsupported action'};
}

export async function performBulkAction(services, statusMap, action, cancellable = null) {
    const sysThaw = [];
    const sysPrimary = [];
    const tasks = [];

    for (const svc of services) {
        if (!svc.enabled)
            continue;
        const state = statusMap.get(svc.id);
        if (!state || state === 'not-installed')
            continue;

        if (svc.type === 'systemd') {
            const unit = normalizeUnitName(svc.target);
            if (!unit)
                continue;
            if (action === 'start') {
                if (state === 'paused')
                    sysThaw.push(unit);
                else if (state === 'stopped')
                    sysPrimary.push(unit);
            } else if (action === 'pause' && state === 'running') {
                sysPrimary.push(unit);
            } else if (action === 'stop' && (state === 'running' || state === 'paused')) {
                if (state === 'paused')
                    sysThaw.push(unit);
                sysPrimary.push(...getSystemdStopUnits(unit));
            }
        } else if (
            (action === 'start' && (state === 'stopped' || state === 'paused')) ||
            (action === 'pause' && state === 'running') ||
            (action === 'stop' && (state === 'running' || state === 'paused'))
        ) {
            tasks.push(performServiceAction(svc, action, state, cancellable));
        }
    }

    // Batch all system-level systemd actions into a single pkexec prompt
    const uniquePrimary = [...new Set(sysPrimary)];
    if (action === 'pause' && uniquePrimary.length > 0) {
        tasks.push(execAsync(['pkexec', 'systemctl', 'freeze', '--', ...uniquePrimary], cancellable));
    } else if ((action === 'start' || action === 'stop') && (sysThaw.length > 0 || uniquePrimary.length > 0)) {
        if (sysThaw.length === 0) {
            tasks.push(execAsync(['pkexec', 'systemctl', action, '--', ...uniquePrimary], cancellable));
        } else if (uniquePrimary.length === 0) {
            tasks.push(execAsync(['pkexec', 'systemctl', 'thaw', '--', ...sysThaw], cancellable));
        } else {
            tasks.push(execAsync(
                ['pkexec', 'sh', '-c', SYSTEMD_THAW_THEN_CMD_SCRIPT, '_', action, String(sysThaw.length), ...sysThaw, ...uniquePrimary],
                cancellable
            ));
        }
    }

    await Promise.allSettled(tasks);
}

export async function autoDetectServices(existingServices, cancellable = null) {
    const existingKeys = new Set(
        existingServices.map(s => `${s.type}:${s.type.startsWith('systemd') ? normalizeUnitName(s.target) : s.target}`)
    );
    const existingGroups = new Set();
    for (const s of existingServices) {
        if (s.type === 'systemd') {
            const match = KNOWN_SYSTEMD_CATALOG.find(item => item.pattern.test(normalizeUnitName(s.target)));
            if (match?.group)
                existingGroups.add(match.group);
        }
    }

    const foundUnits = new Set();
    for (const dirPath of ['/lib/systemd/system', '/usr/lib/systemd/system', '/etc/systemd/system']) {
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

    const discovered = [];
    for (const unit of [...foundUnits].sort()) {
        const match = KNOWN_SYSTEMD_CATALOG.find(item => item.pattern.test(unit));
        if (!match)
            continue;
        const key = `systemd:${unit}`;
        if (existingKeys.has(key) || (match.group && existingGroups.has(match.group)))
            continue;
        existingKeys.add(key);
        if (match.group)
            existingGroups.add(match.group);

        const displayName = unit.startsWith('php') && unit.endsWith('-fpm.service')
            ? unit.replace('.service', '').toUpperCase()
            : match.name;

        discovered.push(normalizeService({
            id: `auto-${unit.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
            name: displayName,
            type: 'systemd',
            target: unit,
            icon: match.icon,
            enabled: true,
        }));
    }

    const dockerRes = await execAsync(['docker', 'ps', '-a', '--format', '{{.Names}}\t{{.Image}}'], cancellable);
    if (dockerRes.ok && dockerRes.stdout.trim()) {
        for (const line of dockerRes.stdout.trim().split('\n')) {
            const [rawName, image] = line.split('\t');
            const name = rawName?.trim();
            if (!name || existingKeys.has(`docker-container:${name}`))
                continue;
            existingKeys.add(`docker-container:${name}`);

            const imgLower = (image || name).toLowerCase();
            const iconMatch = DOCKER_IMAGE_ICONS.find(([kw]) => imgLower.includes(kw));

            discovered.push(normalizeService({
                id: `docker-${name.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
                name,
                type: 'docker-container',
                target: name,
                icon: iconMatch ? iconMatch[1] : 'docker',
                enabled: true,
            }));
        }
    }

    return discovered;
}
