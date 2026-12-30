// electron-builder afterPack hook. Without an Apple Developer certificate electron-builder leaves the
// Mac app unsigned, and Apple Silicon refuses to open unsigned code, so sign it ad hoc here.
const { execFileSync } = require('node:child_process');
const path = require('node:path');

exports.default = async function adhocSign(context) {
  // Windows builds skip this, and so does a Mac build that has a real certificate.
  if (context.electronPlatformName !== 'darwin' || process.env.CSC_LINK) return;
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
};
