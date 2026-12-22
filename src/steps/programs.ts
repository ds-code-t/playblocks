/** Programs for the apps every machine has, by the name a person uses, per platform. */
export const BUILT_IN_PROGRAMS: Record<string, Record<string, string>> = {
  win32: {
    notepad: 'notepad.exe',
    calculator: 'calc.exe',
    paint: 'mspaint.exe',
    wordpad: 'write.exe',
    'command prompt': 'cmd.exe',
    powershell: 'powershell.exe',
    'character map': 'charmap.exe',
  },
  darwin: {
    notepad: 'TextEdit',
    textedit: 'TextEdit',
    calculator: 'Calculator',
    terminal: 'Terminal',
    finder: 'Finder',
  },
  linux: {
    notepad: 'gedit',
    'text editor': 'gedit',
    calculator: 'gnome-calculator',
    terminal: 'gnome-terminal',
  },
};
