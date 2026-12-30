import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { getLang } from './i18n.ts';
import { ONLINE } from './mode.ts';
import './styles.css';

document.documentElement.lang = getLang() === 'zh' ? 'zh-CN' : 'en';
if (ONLINE && getLang() === 'zh') document.title = '样本量计算器（在线，免费）· Powersmith';
createRoot(document.getElementById('root')!).render(<App />);
