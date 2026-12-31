# Apple Journal for Obsidian

Obsidian 中的 **Apple Journal 風格日記**。把 Markdown 筆記變成溫暖、書本般的日記：每日寫作流、月曆、那年今日、照片牆，以及天氣和地點小細節。全部保存在本地 Vault 中。

> 基於優秀的 [Journal-For-Obsidian](https://github.com/Lam-L/ObJournal) 專案。

**語言：** [English](README.md) · [简体中文](README-zh_cn.md) · [日本語](README-ja.md) · [繁體中文](README-zh_tw.md)

---

## 功能

- **日記流**：按「今天／昨天／月份」分組，卡片顯示標題、摘要、日期、天氣、地點和照片牆。
- **月曆**：日期格帶條目圓點和封面縮圖，點擊日期開啟當天日記。
- **那年今日**：顯示往年同月同日的日記，標註「N 年前」。
- **新增日記**：`+` 按鈕建立以日期命名的筆記，並附上 frontmatter：
  ```yaml
  ---
  date: 2026-12-20
  weather:
  location:
  ---
  ```
  可在設定中指定自己的範本，支援 `{{date}}`、`{{year}}`、`{{month}}`、`{{day}}`、`{{title}}`、`{{time}}` 變數。
- **編輯頁圖片版面**（可選）：Live Preview 中的圖片按日記卡片同樣的 1–5+ 網格排列。
- **多語言**：English、简体中文、繁體中文、日本語、Français。
- **本地儲存**：IndexedDB 快取條目與縮圖，不上傳任何資料。

## 不包含

- **建議／寫作提示／「值得記錄的時刻」功能被有意省略。** 外掛不會分析照片、位置或日曆來推薦主題。

## 使用

1. 設定 → **Apple Journal** → 選擇日記資料夾（或掃描整個 Vault）。
2. `Ctrl/Cmd + P` → **Open Apple Journal**。
3. 點擊 **New Entry** 寫下今天的日記。
