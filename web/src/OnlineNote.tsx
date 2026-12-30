// What a visitor of the online version should know: where the calculations are, and that there is a program too.
import { APP_VERSION } from '../../core/model.ts';
import { t, useLang } from './i18n.ts';

export function OnlineNote() {
  useLang();
  return (
    <div className="online-note">
      <p>{t('onlineKept')}</p>
      <p>
        Powersmith {APP_VERSION} · <a href="https://github.com/will21133/powersmith">{t('onlineSource')}</a>
      </p>
    </div>
  );
}
