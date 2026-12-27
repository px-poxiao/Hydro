import { useRef, useState } from 'react';
import { useBuildUrl } from '../hooks/use-build-url';
import type { UserDoc } from '../types/hydro';
import { type RoleAwareUser, rootUserClass } from '../utils/user';

function readBadge(value?: string) {
  const [label, background, foreground] = (value || '').split('#');
  const color = (hex?: string) => hex && /^(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(hex) ? `#${hex}` : undefined;
  return { label, background: color(background), foreground: color(foreground) };
}

export function UserName({ user, children, fallback }: { user?: RoleAwareUser | null, children?: React.ReactNode, fallback?: string }) {
  const { label, background, foreground } = readBadge(user?.badge);
  return (
    <span className={rootUserClass(user).trim()}>
      {children ?? (user?.displayName || user?.uname || fallback)}
      {label && (
        <span className="hx-user-badge" title={label} style={{ backgroundColor: background }}>
          <span style={{ color: foreground }}>{label}</span>
        </span>
      )}
    </span>
  );
}

export function BadgeEditor({ user }: { user: UserDoc }) {
  const buildUrl = useBuildUrl();
  const dialog = useRef<HTMLDialogElement>(null);
  const initial = readBadge(user.badge);
  const [label, setLabel] = useState(initial.label);
  const [custom, setCustom] = useState(!!initial.background);
  const [color, setColor] = useState(initial.background?.length === 4
    ? initial.background.replace(/[a-f0-9]/gi, '$&$&') : initial.background || '#9333ea');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const count = Array.from(label.trim()).length;
  const invalid = count > 20 || /[#\p{Cc}\p{Bidi_Control}]/u.test(label);
  const preview = { ...user, badge: label.trim() + (custom ? color : '') };

  async function save(clear = false) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(buildUrl('user_badge', { uid: user._id }), {
        method: 'POST', headers: { Accept: 'application/json' },
        body: new URLSearchParams({ label: clear ? '' : label.trim(), color: !clear && custom ? color : '' }),
      });
      const result = await response.json();
      if (!response.ok || result.error) setError('保存失败，请检查称号和管理权限。');
      else if (result.url === buildUrl('user_sudo')) window.location.assign(result.url);
      else if (typeof result.badge === 'string') window.location.reload();
      else setError('保存未确认，请刷新后核对。');
    } catch {
      setError('连接失败，请稍后重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="hx-btn hx-btn--ghost hx-btn--sm" onClick={() => dialog.current?.showModal()}>
        设置称号
      </button>
      <dialog className="hx-badge-dialog" ref={dialog} aria-label="设置用户称号">
        <form onSubmit={(event) => { event.preventDefault(); if (count && !invalid) save(); }}>
          <strong>设置用户称号</strong>
          <div className="hx-badge-preview"><UserName user={preview} /></div>
          <label className="hx-field">称号文字
            <input
              className="hx-input"
              value={label}
              placeholder="Wonderful Answer"
              required
              onChange={(event) => setLabel(event.target.value)}
              aria-invalid={invalid} />
          </label>
          <small>最多 20 个字符，不能包含 # 或控制字符 · {count}/20</small>
          <div className="hx-badge-controls">
            <label><input type="checkbox" checked={!custom} onChange={() => setCustom(!custom)} /> 跟随用户名颜色</label>
            {custom && <input aria-label="称号背景色" type="color" value={color} onChange={(event) => setColor(event.target.value)} />}
          </div>
          {error && <span role="alert">{error}</span>}
          <div className="hx-badge-controls">
            {initial.label && <button type="button" className="hx-link-btn" disabled={busy} onClick={() => save(true)}>清除称号</button>}
            <button type="button" className="hx-btn hx-btn--ghost hx-btn--sm" onClick={() => dialog.current?.close()}>取消</button>
            <button type="submit" className="hx-btn hx-btn--primary hx-btn--sm" disabled={busy || invalid || !count}>保存</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
