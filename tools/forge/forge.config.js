require('dotenv').config();

const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const packageJson = require('./../../package.json');
const rootDir = process.cwd();

const linuxIconPng = path.join(rootDir, 'assets/build/icon_512.png');

function fixMacCreationDates(targetDir) {
  if (process.platform !== 'darwin' || !fs.existsSync('/usr/bin/SetFile')) {
    return;
  }

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const setFileDate = `${pad(now.getMonth() + 1)}/${pad(now.getDate())}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const paths = [];
  const walk = (dir) => {
    paths.push(dir);
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else {
        paths.push(fullPath);
      }
    }
  };

  walk(targetDir);

  const chunkSize = 200;
  for (let i = 0; i < paths.length; i += chunkSize) {
    execFileSync('/usr/bin/SetFile', ['-P', '-d', setFileDate, '-m', setFileDate, ...paths.slice(i, i + chunkSize)]);
  }
}

module.exports = {
  packagerConfig: {
    asar: true,
    executableName: process.platform === 'linux' ? packageJson.name : packageJson.productName,
    icon: path.join(rootDir, 'assets/build/icon'),
    appBundleId: packageJson.appId,
    ...(process.argv.includes('--no-sign')
      ? {}
      : {
        osxSign: {},
        osxNotarize: {
          appleId: process.env.APPLE_ID,
          appleIdPassword: process.env.APPLE_PASSWORD,
          teamId: process.env.APPLE_TEAM_ID,
        },
      }),
  },
  makers: [
    {
      name: '@electron-forge/maker-dmg',
      config: {
        overwrite: true,
        background: path.join(rootDir, 'assets/build/background-dmg.png'),
        icon: path.join(rootDir, 'assets/build/icon.icns'),
        additionalDMGOptions: {
          window: { size: { width: 660, height: 500 } }
        },
      }
    },
    {
      name: "@electron-forge/maker-squirrel",
      config: {
        setupIcon: path.join(rootDir, 'assets/build/icon.ico'),
        iconUrl: 'https://raw.githubusercontent.com/joeygagliardo/rebeldraw/main/assets/build/icon.ico',
        loadingGif: path.join(rootDir, 'assets/build/loading.gif'),
        name: 'RebelDraw',
        shortcutName: 'RebelDraw',
        setupExe: 'RebelDraw.Setup.exe',
        noMsi: true
      }
    },
    {
      name: "@electron-forge/maker-deb",
      config: {
        options: {
          icon: linuxIconPng,
          categories: ['Graphics', 'Utility'],
          maintainer: "joeygagliardo",
          homepage: 'https://github.com/joeygagliardo/rebeldraw'
        }
      }
    },
    {
      name: "@electron-forge/maker-rpm",
      config: {
        options: {
          icon: linuxIconPng,
          categories: ['Graphics', 'Utility'],
          homepage: 'https://github.com/joeygagliardo/rebeldraw'
        }
      }
    },
    {
      // Second RPM: forces X11 via Exec args in generated .desktop
      name: "@electron-forge/maker-rpm",
      config: {
        options: {
          name: "rebeldraw-x11",
          productName: "RebelDraw (X11)",
          icon: linuxIconPng,
          categories: ['Graphics', 'Utility'],
          homepage: 'https://github.com/joeygagliardo/rebeldraw',
          execArguments: ['--ozone-platform=x11'],
        }
      }
    },
    {
      // Second DEB: forces X11 via custom .desktop template
      name: "@electron-forge/maker-deb",
      config: {
        options: {
          name: "rebeldraw-x11",
          productName: "RebelDraw (X11)",
          icon: linuxIconPng,
          categories: ['Graphics', 'Utility'],
          maintainer: "joeygagliardo",
          homepage: 'https://github.com/joeygagliardo/rebeldraw',
          desktopTemplate: path.join(rootDir, 'assets/build/desktop-x11.desktop.ejs'),
        }
      }
    },
    {
      name: "@electron-forge/maker-zip",
      platforms: ["darwin", "linux", "win32"]
    }
  ],
  plugins: [
    {
      name: '@electron-forge/plugin-webpack',
      config: {
        devContentSecurityPolicy: `default-src 'self' 'unsafe-inline' data:; script-src 'self' 'unsafe-inline' data:`,
        mainConfig: path.join(rootDir, 'tools/webpack/main.js'),
        renderer: {
          config: path.join(rootDir, 'tools/webpack/renderer.js'),
          entryPoints: [
            {
              name: 'app_window',
              html: path.join(rootDir, 'src/renderer/app_page/index.html'),
              js: path.join(rootDir, 'src/renderer/app_page/index.js'),
              preload: {
                js: path.join(rootDir, 'src/renderer/app_page/preload.js'),
              },
            },
            {
              name: 'tray_toolbar_window',
              html: path.join(rootDir, 'src/renderer/tray_toolbar_page/index.html'),
              js: path.join(rootDir, 'src/renderer/tray_toolbar_page/index.js'),
              preload: {
                js: path.join(rootDir, 'src/renderer/tray_toolbar_page/preload.js'),
              },
            },
            {
              name: 'about_window',
              html: path.join(rootDir, 'src/renderer/about_page/index.html'),
              js: path.join(rootDir, 'src/renderer/about_page/index.js'),
              preload: {
                js: path.join(rootDir, 'src/renderer/about_page/preload.js'),
              },
            },
            {
              name: 'settings_window',
              html: path.join(rootDir, 'src/renderer/settings_page/index.html'),
              js: path.join(rootDir, 'src/renderer/settings_page/index.js'),
              preload: {
                js: path.join(rootDir, 'src/renderer/settings_page/preload.js'),
              },
            },
          ]
        },
        devServer: {
          liveReload: false,
        },
      }
    }
  ],
  hooks: {
    packageAfterExtract: async (_forgeConfig, extractPath) => {
      fixMacCreationDates(extractPath);
    },
  },
  publishers: [
    {
      name: '@electron-forge/publisher-github',
      config: {
        repository: {
          owner: packageJson.author.name,
          name: packageJson.name,
        },
        draft: true
      }
    }
  ]
};
