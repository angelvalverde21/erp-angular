const { existsSync, mkdirSync, openSync, closeSync } = require('node:fs');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');

// XAMPP development only. Production queue workers are managed by the server.
if (process.platform !== 'win32') process.exit(0);
const backend = process.env.ERP_BACKEND_PATH || 'C:\\xampp\\htdocs\\erp';
const php = process.env.ERP_PHP_PATH || 'C:\\xampp\\php\\php.exe';
if (!existsSync(path.join(backend, 'artisan')) || !existsSync(php)) {
  console.log('Importación local: configura ERP_BACKEND_PATH y ERP_PHP_PATH para iniciar el procesador.');
  process.exit(0);
}

const check = spawnSync('powershell.exe', ['-NoProfile', '-Command',
  "$ErrorActionPreference = 'Stop'; $workers = @(Get-CimInstance Win32_Process -Filter \"Name = 'php.exe'\" | Where-Object { $_.CommandLine -match 'queue:work\\s+import_shopify' -and $_.CommandLine -match 'import-shopify' }); if ($workers.Count) { 'running' }",
], { encoding: 'utf8', windowsHide: true });
if (check.error || check.status !== 0) {
  console.error('No se pudo verificar el procesador de importación local. No se iniciará una copia adicional.');
  process.exit(1);
}
if (check.stdout.trim() === 'running') {
  console.log('Procesador de importación local activo.');
  process.exit(0);
}

const logs = path.join(backend, 'storage', 'logs');
mkdirSync(logs, { recursive: true });
const output = openSync(path.join(logs, 'import-shopify-worker.log'), 'a');
const errors = openSync(path.join(logs, 'import-shopify-worker-error.log'), 'a');
const worker = spawn(php, [path.join(backend, 'artisan'), 'queue:work', 'import_shopify',
  '--queue=import-shopify', '--sleep=1', '--timeout=900', '--tries=0'], {
  cwd: backend, detached: true, windowsHide: true, stdio: ['ignore', output, errors],
});
worker.on('error', error => {
  console.error(`No se pudo iniciar el procesador de importación: ${error.message}`);
  process.exitCode = 1;
});
worker.on('spawn', () => console.log(`Procesador de importación local iniciado (PID ${worker.pid}).`));
worker.unref();
closeSync(output);
closeSync(errors);
