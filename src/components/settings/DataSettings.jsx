import { useRef, useState } from 'react';
import { DownloadSimpleIcon, TrashIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { useBackup } from '../../hooks/useSettings';
import Button from '../ui/Button';
import { Note } from './parts';

export default function DataSettings() {
  const { exportData, importData, clearAllData } = useBackup();
  const [confirming, setConfirming] = useState(false);
  const fileInput = useRef(null);

  const restore = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be tried again
    if (!file) return;
    try {
      const { exportedAt, skipped } = await importData(file);
      const warning = skipped?.length
        ? `\n\n${skipped.join(', ')} could not be restored: too large for this device's storage. Everything else was.`
        : '';
      alert(`Backup from ${new Date(exportedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} restored. The app will now refresh.${warning}`);
      window.location.reload();
    } catch (err) {
      alert(`Couldn't restore that backup: ${err.message}`);
    }
  };

  const clear = async () => {
    await clearAllData();
    window.location.reload();
  };

  return (
    <div className="space-y-3">
      <Button variant="secondary" onClick={exportData} style={{ width: '100%' }}><DownloadSimpleIcon size={18} />Export backup</Button>
      <Button variant="secondary" onClick={() => fileInput.current.click()} style={{ width: '100%' }}><UploadSimpleIcon size={18} />Restore backup</Button>
      <input ref={fileInput} type="file" accept=".json" onChange={restore} className="hidden" />
      <Note>Backups include your AI keys, so keep the file private. To move to a new phone, export here and restore there.</Note>

      <div className="pt-4 border-t border-border">
        {confirming ? (
          <div className="space-y-3">
            <p role="alert" className="text-sm text-text-strong text-center">Delete everything on this device? This can't be undone.</p>
            <div className="flex gap-2.5">
              <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)}>Cancel</Button>
              <Button variant="destructive" className="flex-1" onClick={clear}>Delete everything</Button>
            </div>
          </div>
        ) : (
          <Button variant="destructive" onClick={() => setConfirming(true)} style={{ width: '100%' }}><TrashIcon size={18} />Clear all data</Button>
        )}
      </div>
    </div>
  );
}
