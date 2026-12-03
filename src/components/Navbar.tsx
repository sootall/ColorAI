import React from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Compass,
  FolderKanban,
  Home,
  Network,
  Palette,
  AlertTriangle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useProjects } from '../context/ProjectContext';

const navItems = [
  { to: '/', label: '總覽首頁', icon: Home, end: true },
  { to: '/quest', label: '任務委託 Quest', icon: Compass },
  { to: '/studio', label: '自由創作 Studio', icon: Palette },
  { to: '/graph', label: '3D 理念圖譜', icon: Network },
  { to: '/projects', label: '專案庫', icon: FolderKanban },
];

export const Navbar: React.FC = () => {
  const { activeProject, backendHealth, healthChecked } = useProjects();

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E3DC] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-[1600px] items-center justify-between px-4 lg:px-6">
        <div className="flex items-center gap-6">
          <Link to="/" className="group flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2F6F5E] text-white shadow-xs transition-transform group-hover:scale-105">
              <span className="text-sm font-bold tracking-tight">CV</span>
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-[#1A1A18]">
                  COLORVERSE 2.0
                </span>
                <span className="rounded bg-[#EEF5F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#2F6F5E]">
                  色譜知圖
                </span>
              </div>
              <p className="hidden text-[11px] text-[#62605A] sm:block">
                AI 色彩學習與決策圖譜工作台
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="主導覽列">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#1A1A18] text-white'
                      : 'text-[#52504A] hover:bg-[#F2F0EB] hover:text-[#1A1A18]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {activeProject?.isOutOfSync && (
            <Link
              to="/studio"
              className="flex items-center gap-1.5 rounded-full border border-[#F0C29D] bg-[#FFF5ED] px-2.5 py-1 text-xs font-medium text-[#B85719] transition-colors hover:bg-[#FEEAD9]"
              title="圖譜中已有色碼修改尚未重新套用至影像"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">圖譜與圖片尚未同步</span>
            </Link>
          )}

          {activeProject && (
            <div className="hidden items-center gap-2 rounded-lg border border-[#E6E3DC] bg-[#F8F7F4] px-2.5 py-1 text-xs lg:flex">
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                  activeProject.mode === 'QUEST'
                    ? 'bg-[#FDF1E7] text-[#C25E1E]'
                    : 'bg-[#EEF5F2] text-[#2F6F5E]'
                }`}
              >
                {activeProject.mode}
              </span>
              <span className="max-w-[180px] truncate font-medium text-[#1A1A18]">
                {activeProject.name}
              </span>
            </div>
          )}

          <div
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              !healthChecked
                ? 'border-[#E6E3DC] bg-[#F8F7F4] text-[#62605A]'
                : backendHealth.ok
                  ? backendHealth.geminiConfigured
                    ? 'border-[#C4E1D6] bg-[#EEF7F3] text-[#245A4C]'
                    : 'border-[#E6E3DC] bg-[#F8F7F4] text-[#62605A]'
                  : 'border-[#F3C5C5] bg-[#FEF2F2] text-[#B91C1C]'
            }`}
            title={
              !healthChecked
                ? '正在確認後端代理連線狀態…'
                : backendHealth.ok
                  ? backendHealth.geminiConfigured
                    ? `後端安全代理已連線（Gemini API 就緒：${backendHealth.chatModel}）`
                    : '後端代理運作中（尚未於 .env 設定 GEMINI_API_KEY，對話使用結構化預設引擎）'
                  : '無法連線至後端 API 代理（請確認 npm run dev 已啟動 port 3001）'
            }
          >
            {!healthChecked || backendHealth.ok ? (
              <Wifi className="h-3.5 w-3.5" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {!healthChecked
                ? '連線確認中'
                : backendHealth.ok
                  ? backendHealth.geminiConfigured
                    ? 'Gemini API 就緒'
                    : '本機引擎模式'
                  : '後端離線'}
            </span>
          </div>
        </div>
      </div>

      {/* Mobile Nav */}
      <nav className="flex items-center gap-1 overflow-x-auto border-t border-[#ECEAE4] px-3 py-1.5 md:hidden">
        {navItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                isActive ? 'bg-[#1A1A18] text-white' : 'text-[#52504A]'
              }`
            }
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </header>
  );
};
