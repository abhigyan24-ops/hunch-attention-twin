// Installer adapter for Windows and macOS: avoids Electron's native Rust .node extractor.
// Electron verifies the official archive checksum before calling this API.
const { execFile } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs/promises');

// Uses .NET directly instead of Expand-Archive: a PowerShell 7 parent process can pass on
// module paths that Windows PowerShell cannot load.
const script = `
$ErrorActionPreference = 'Stop'
[void][Reflection.Assembly]::LoadWithPartialName('System.IO.Compression')
[void][Reflection.Assembly]::LoadWithPartialName('System.IO.Compression.FileSystem')
$root = [IO.Path]::GetFullPath($env:DHYAN_DESTINATION).TrimEnd('\\') + '\\'
$zip = [IO.Compression.ZipFile]::OpenRead($env:DHYAN_ARCHIVE)
try {
  foreach ($entry in $zip.Entries) {
    $target = [IO.Path]::GetFullPath([IO.Path]::Combine($root, $entry.FullName))
    if (-not $target.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { throw 'Archive entry leaves the destination folder' }
    if ($entry.Name -eq '') { [void][IO.Directory]::CreateDirectory($target); continue }
    [void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target))
    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $true)
  }
} finally { $zip.Dispose() }
`;

async function extract(zipPath, options) {
  if (process.platform !== 'win32' && process.platform !== 'darwin') throw new Error('Hunch desktop builds on Windows and macOS only');
  if (typeof zipPath !== 'string' || !path.isAbsolute(zipPath) || !options || typeof options.dir !== 'string' || !path.isAbsolute(options.dir)) throw new Error('Absolute archive and destination paths required');
  await fs.mkdir(options.dir, { recursive: true });
  if (process.platform === 'darwin') {
    // ditto ships with macOS and keeps the symlinks and permissions inside Electron.app.
    await new Promise((resolve, reject) => execFile('/usr/bin/ditto', ['-x', '-k', zipPath, options.dir], (error, _stdout, stderr) =>
      error ? reject(new Error(`Electron archive extraction failed: ${stderr.trim() || error.message}`)) : resolve()));
    return;
  }
  const executable = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const env = { ...process.env, DHYAN_ARCHIVE: zipPath, DHYAN_DESTINATION: options.dir };
  await new Promise((resolve, reject) => execFile(executable, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, env }, (error, _stdout, stderr) =>
    error ? reject(new Error(`Electron archive extraction failed: ${stderr.trim() || error.message}`)) : resolve()));
}
module.exports = { extract, default: extract };
