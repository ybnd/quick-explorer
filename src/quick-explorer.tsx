import {MenuItem, Plugin, TFolder} from "./obsidian";
import {use, command, addCommands, isLeafAttached, StyleSettings} from "@ophidian/core";
import {Explorer, hoverSource} from "./Explorer";

import "./redom-jsx";
import "./styles.scss"
import { navigateFile } from "./file-info";
import { App, PluginSettingTab, Setting } from 'obsidian';

declare module "obsidian" {
    interface Workspace {
        registerHoverLinkSource(source: string, info: {display: string, defaultMod?: boolean}): void
        unregisterHoverLinkSource(source: string): void
    }
    interface Menu {
        sections: string[]
    }
}

export interface Settings {
  autoPreview: boolean;
}

export function getSettings(app: App): Settings {
  return (app as any).plugins.plugins['quick-explorer'].settings;
}

export default class QE extends Plugin {
    statusbarItem: HTMLElement

    use = use.plugin(this);
    explorers = this.use(Explorer).watch();
    ss = this.use(StyleSettings);

    settings: Settings;

    updateCurrent(leaf = this.app.workspace.activeLeaf, file = this.app.workspace.getActiveFile()) {
        if (isLeafAttached(leaf)) this.explorers.forLeaf(leaf).update(file);
    }

    async loadSettings() {
      this.settings = Object.assign({}, { autoPreview: false }, await this.loadData())
    }

    async saveSettings() {
      await this.saveData(this.settings);
    }

    async onload() {
        this.app.workspace.registerHoverLinkSource(hoverSource, {
            display: 'Quick Explorer', defaultMod: true
        });

        await this.loadSettings();
        this.addSettingTab(new QEST(this.app, this));

        this.registerEvent(this.app.workspace.on("file-open", () => this.updateCurrent()));
        this.registerEvent(this.explorers.onLeafChange(leaf => this.updateCurrent(leaf)));

        this.addCommand({ id: "browse-vault",   name: "Browse vault",          callback: () => { this.explorers.forWindow()?.browseVault(); }, });
        this.addCommand({ id: "browse-current", name: "Browse current folder", callback: () => { this.explorers.forWindow()?.browseCurrent(); }, });

        addCommands(this);

        this.registerEvent(this.app.workspace.on("file-menu", (menu, file, source) => {
            let item: MenuItem
            if (source !== "quick-explorer") menu.addItem(i => {
                i.setIcon("folder").setTitle("Show in Quick Explorer").onClick(e => { this.explorers.forDom(item.dom)?.browseFile(file); });
                item = i;
                item.setSection?.("view");
            })
            if (item) {
                const revealFile = i18next.t(`plugins.file-explorer.action-reveal-file`);
                const idx = menu.items.findIndex(i => i.titleEl?.textContent === revealFile);
                if (idx > -1) {
                    // Remove this once 0.15.3+ is required
                    if (!menu.sections) (menu.dom as HTMLElement).insertBefore(item.dom, menu.items[idx].dom);
                    menu.items.remove(item);
                    menu.items.splice(idx, 0, item);
                }
            }
        }));

        Object.defineProperty(TFolder.prototype, "basename", {get(){ return this.name; }, configurable: true})
    }

    [command("go-next",  "Go to next file in folder")]     () { return this.goFile( 1, true); }
    [command("go-prev",  "Go to previous file in folder")] () { return this.goFile(-1, true); }
    [command("go-first", "Go to first file in folder")]    () { return this.goFile(-1, false); }
    [command("go-last",  "Go to last file in folder")]     () { return this.goFile( 1, false); }

    goFile(dir: number, relative: boolean) {
        return () => {
            const curFile = app.workspace.getActiveFile();
            const goFile = curFile && navigateFile(curFile, dir, relative);
            if (goFile && goFile !== curFile) app.workspace.activeLeaf.openFile(goFile);
        }
    }

    onunload() {
        this.app.workspace.unregisterHoverLinkSource(hoverSource);
    }

}


export class QEST extends PluginSettingTab {
  plugin: QE;

  constructor(app: App, plugin: QE) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    let { containerEl } = this;

    containerEl.empty();

    new Setting(containerEl)
      .setName("Auto hover")
      .setDesc("Whether to automatically open a preview when hovering over a file in the Quick Explorer. When disabled, press the Cmd/Ctrl key to display the preview (cfr. Page preview plugin)")
      .addToggle((text) =>
        text
          .setValue(this.plugin.settings.autoPreview)
          .onChange(async (value) => {
            this.plugin.settings.autoPreview = value;
            await this.plugin.saveSettings();
          })
      );
  }
}
