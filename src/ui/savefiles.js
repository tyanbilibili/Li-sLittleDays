import { $, toast } from '../core/util.js';
import { getState, importSave } from '../core/store.js';

export function initSaveFiles() {
  const fileInput = $('#saveFile');
  const message = $('#saveMessage');
  window.addEventListener('app:save-unavailable', () => { $('#saveWarning').hidden = false; });
  window.addEventListener('app:save-conflict', () => {
    const warning = $('#saveWarning');
    warning.textContent = '进度已在其他页面更新。本页不再自动保存，以免覆盖进度。请关闭其他页面后重新打开。';
    warning.hidden = false;
  });
  $('#exportSave').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ game: 'kuri-days', format: 1, state: getState() })], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `它的小日子-存档-${new Date().toISOString().slice(0, 10)}.json`;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    toast('存档文件已准备好。');
  });
  $('#importSave').addEventListener('click', () => { message.textContent = ''; fileInput.click(); });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > 4_000_000) { message.textContent = '这份文件太大了。请选择游戏导出的 JSON 存档。'; return; }
    if (!window.confirm('导入会替换当前进度。确定导入这份存档吗？')) return;
    try {
      importSave(await file.text());
      location.reload();
    } catch (error) {
      message.textContent = error instanceof SyntaxError ? '无法读取这份 JSON 存档。' : error.message;
    }
  });
}
