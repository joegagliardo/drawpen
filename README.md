<p align="center">
  <img src="https://github.com/joeygagliardo/rebeldraw/blob/main/assets/static/icon.png?raw=true" height="200">
  <h3 align="center">RebelDraw</h3>
  <p align="center">An open-source screen annotation tool</p>
</p>

<p align="center">
  <a href='https://github.com/joeygagliardo/rebeldraw/releases/latest/download/RebelDraw.Setup.exe'>
    <img alt='Get it on Windows' width="134px" src='https://github.com/joeygagliardo/rebeldraw/blob/main/assets/static/BadgeWindows.png?raw=true'/>
  </a>
  <a href='https://github.com/joeygagliardo/rebeldraw/releases/latest/download/RebelDraw-1.0.0-arm64.dmg'>
    <img alt='Get it on macOS' width="134px" src='https://github.com/joeygagliardo/rebeldraw/blob/main/assets/static/BadgeMacOS.png?raw=true'/>
  </a>
  <a href='https://github.com/joeygagliardo/rebeldraw/releases/latest/download/rebeldraw_1.0.0_amd64.deb'>
    <img alt='Get it on Linux' width="134px" src='https://github.com/joeygagliardo/rebeldraw/blob/main/assets/static/BadgeLinux.png?raw=true'/>
  </a>
</p>

---

![RebelDraw](https://github.com/joeygagliardo/rebeldraw/blob/main/assets/static/main.png?raw=true)

![RebelDraw - Usage](https://github.com/joeygagliardo/rebeldraw/blob/main/assets/static/main.gif?raw=true)

![RebelDraw - Pointer Mode](https://github.com/joeygagliardo/rebeldraw/blob/main/assets/static/pointer-mode.gif?raw=true)

### Installation

You can download RebelDraw for **free** from [releases](https://github.com/joeygagliardo/rebeldraw/releases)

### Known issues

On some Linux setups running **Wayland** (e.g. Fedora KDE Plasma, Zorin), RebelDraw may start with a **segmentation fault**. [Explanation In Details](https://github.com/IsmaelMartinez/teams-for-linux/blob/1c28e146ca78bcb0ec4df317d7f0684984adf205/docs-site/docs/development/research/wayland-x11-ozone-platform-investigation.md)

#### Workaround:

- Run RebelDraw with X11 backend: `rebeldraw --ozone-platform=x11`
- Use RebelDraw `rebeldraw-x11` package available in [releases](https://github.com/joeygagliardo/rebeldraw/releases/latest/)

### Keybindings

| Command                                 | Keybindings                                                  | Comment |
| --------------------------------------- | ------------------------------------------------------------ | - |
| Enable Draw/Pointer Mode                | <kbd>CMD/CTRL + SHIFT + D</kbd> | Global shortcut |
| Activate Pen                            | <kbd>1</kbd> / <kbd>CMD/CTRL + SHIFT + P</kbd> | |
| Activate/Switch Shapes (Arrow/Square/etc.)   | <kbd>2</kbd> | |
| Activate Text                           | <kbd>3</kbd> / <kbd>CMD/CTRL + SHIFT + T</kbd> | |
| Activate Highlighter                    | <kbd>4</kbd> / <kbd>CMD/CTRL + SHIFT + H</kbd> | |
| Activate Laser                          | <kbd>5</kbd> / <kbd>CMD/CTRL + SHIFT + L</kbd> | |
| Activate Eraser                         | <kbd>6</kbd> / <kbd>E</kbd> | |
| Switch Color                            | <kbd>7</kbd> | |
| Switch Thickness (Width)                | <kbd>8</kbd> / <kbd>CMD/CTRL + SHIFT + +/-</kbd> / <kbd>+/-</kbd> | |
| Show/Hide Toolset                       | <kbd>CMD/CTRL + SHIFT + M</kbd> | |
| Show/Hide Whiteboard                    | <kbd>CMD/CTRL + SHIFT + W</kbd> | |
| Swap Colors                             | <kbd>CMD/CTRL + SHIFT + C</kbd> | |
| Clear Desk                              | <kbd>CMD/CTRL + SHIFT + K</kbd> | |
| Capture Screen                          | <kbd>CMD/CTRL + SHIFT + S</kbd> | |
| Settings Page                           | <kbd>CMD/CTRL + ,</kbd> | |
| Reset to original                       | | Resets all app settings <br /> (keys, colors, toolbar position, etc.)  |

### Contributing

Please read our [Contributing Guidelines](CONTRIBUTING.md) for more information.

### License

RebelDraw is licensed under the MIT Open Source license.
For more information, see [LICENSE](LICENSE).
