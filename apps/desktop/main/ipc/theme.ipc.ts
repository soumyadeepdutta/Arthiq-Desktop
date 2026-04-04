import { ipcMain } from "electron";
import type { ThemeService, ThemePreference } from "../theme.service.js";

const IPC_NAMESPACE = "arthiq";

export function registerThemeIpc(themeService: ThemeService): void {
  ipcMain.handle(`${IPC_NAMESPACE}:theme:get`, () => {
    return Promise.resolve(themeService.getState());
  });

  ipcMain.handle(
    `${IPC_NAMESPACE}:theme:set`,
    (_event, payload: { mode?: ThemePreference }) => {
      const mode = payload?.mode;
      if (mode !== "system" && mode !== "light" && mode !== "dark") {
        return Promise.reject(new Error("Invalid theme mode"));
      }
      return Promise.resolve(themeService.setPreference(mode));
    }
  );

  ipcMain.handle(`${IPC_NAMESPACE}:theme:subscribe`, (event) => {
    themeService.addSubscriber(event.sender);
    return Promise.resolve(undefined);
  });

  ipcMain.handle(`${IPC_NAMESPACE}:theme:unsubscribe`, (event) => {
    themeService.removeSubscriber(event.sender);
    return Promise.resolve(undefined);
  });

  ipcMain.handle(`${IPC_NAMESPACE}:settings:get`, () => {
    return Promise.resolve(themeService.getSettings());
  });
}
