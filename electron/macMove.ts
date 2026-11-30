import { app, dialog } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

// macOS, installed builds only. An app opened from the disk image or from Downloads can be run by macOS from a
// read-only place whose path changes, and Marketo writes its own path into Chrome's helper entry and into each AI
// app's settings. So at the first start outside the Applications folder the user is asked, once, whether to move it
// there. Yes: Electron moves the app, quits and opens it again from Applications. No is remembered (a small marker
// file in the data folder) and the question does not come back.

/**
 * True when the app is being moved: it is quitting and will open again from the Applications folder, so the caller
 * stops starting up. False in every other case (not a Mac, not installed, already there, asked before, answered no,
 * or the move did not work).
 */
export async function offerMoveToApplications(dataDir: string, log: (level: 'info' | 'warn' | 'error', message: string) => void): Promise<boolean> {
  if (process.platform !== 'darwin' || !app.isPackaged) return false;
  // Started by an AI app, for a background run or as another profile's window: nobody may be there to answer, and a
  // question on screen would hold the run up.
  if (process.argv.some((a) => a === '--background' || a.startsWith('--launched-by-agent') || a.startsWith('--profile='))) return false;
  try {
    if (app.isInApplicationsFolder()) return false;
  } catch {
    return false;
  }
  const marker = path.join(dataDir, 'mac-move-asked');
  if (fs.existsSync(marker)) return false;
  const remember = (): void => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(marker, `${new Date().toISOString()}\n`);
    } catch {
      /* best effort: it is asked again next start */
    }
  };
  const answer = await dialog.showMessageBox({
    type: 'question',
    title: 'Krypt Marketo',
    message: 'Move Krypt Marketo to your Applications folder?',
    detail: 'It is not running from Applications right now. From other places macOS can start it from a path that changes, and Chrome and your AI app then lose track of it. Moving takes a moment, and Marketo opens again by itself.',
    buttons: ['Move to Applications', 'Leave it here'],
    defaultId: 0,
    cancelId: 1,
  });
  if (answer.response !== 0) {
    remember();
    log('info', 'not in the Applications folder: the user chose to leave the app where it is');
    return false;
  }
  try {
    if (app.moveToApplicationsFolder()) {
      log('info', 'moving the app to the Applications folder: it opens again from there');
      return true;
    }
    // False: the move was not allowed (the password box was closed, for one).
    remember();
    log('warn', 'the app was not moved to the Applications folder (macOS did not allow it)');
  } catch (e) {
    remember();
    log('warn', `the app could not be moved to the Applications folder: ${(e as Error).message}`);
  }
  await dialog
    .showMessageBox({
      type: 'warning',
      title: 'Krypt Marketo',
      message: 'Krypt Marketo could not be moved.',
      detail: 'You can do it by hand: quit Marketo, drag Krypt Marketo into the Applications folder in Finder, then open it from there. Marketo keeps starting from here for now.',
      buttons: ['OK'],
    })
    .catch(() => undefined);
  return false;
}
