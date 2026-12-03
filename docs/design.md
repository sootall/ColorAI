# 系統架構設計、F-to-P 映射與 UI 規範

## F-to-P 模組映射矩陣

| 需求編號 | 設計模組 | 核心職責 | 對應程式碼 |
| :--- | :--- | :--- | :--- |
| F01 | P01 任務引導與對話推薦引擎 | 載入關卡限制、呼叫後端結構化 JSON 配色代理、維護鎖定色與多輪上下文 | `src/services/chatSession.ts`, `src/components/ChatPanel.tsx` |
| F02 | P02 語意改色處理模組 | 後端安全代理呼叫多模態影像編輯、Prompt 組合、自動重試與捲簾對比 | `server/index.ts`, `src/services/imageEditApi.ts`, `src/components/ImageCanvas.tsx` |
| F03 | P03 3D 理念圖譜與存取系統 | `3d-force-graph` / `Three.js` 空間渲染、2D 清單切換、Undo 歷史、`isOutOfSync` 檢查、IndexedDB 存取 | `src/components/GraphViewer.tsx`, `src/services/projectStorage.ts` |

## 視覺與介面規範（70% 極簡專業 + 30% 活潑互動）
- **畫布基底**：溫潤紙感灰白 `#F8F7F4` 與純白卡片 `#FFFFFF`，搭配低飽和細邊框 `#E7E5DF`，營造專業設計工具空間感。
- **互動亮點**：以鼠尾草森林綠 `#2F6F5E` 為主色、琥珀暖橘 `#D97736` 與鈷藍 `#3B6FD4` 點綴微互動與關卡徽章。
- **三欄式 Studio 配置**：
  - 左欄：對話與色票提案（可鎖定色彩、單鍵套用）
  - 中欄：捲簾對比畫布（原圖 / 改色成果、失敗紀錄備援）
  - 右欄：色票角色檢視、WCAG 2.2 即時對比度檢測與理由確認工作台
