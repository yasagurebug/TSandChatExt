# YouTube Focus Switcher

YouTube のライブ配信ページ上で、YouTube チャット入力欄と YouTubeLiveClock のタイムスタンプ入力欄をホットキーで切り替える Chrome 拡張です。

## インストール

1. Chrome で `chrome://extensions/` を開く
2. 右上の「デベロッパー モード」を有効にする
3. 「パッケージ化されていない拡張機能を読み込む」を選ぶ
4. このリポジトリのルートディレクトリを指定する

## 使い方

- `Alt+Shift+W`: YouTube チャット入力欄へフォーカス
- `Alt+Shift+Q`: YouTubeLiveClock 入力欄へフォーカス

切り替え時に、それぞれの入力欄で前回のキャレット位置または選択範囲を復元します。

ホットキーを変えたい場合は、`content.js` 先頭の `HOTKEYS` 定数を編集してください。
LiveClock 側は DOM 差し替えに備えて複数の候補セレクタを順に探索します。

拡張アイコンをクリックすると、診断用に現在のタブへ手動実行マーカーを入れられます。

## 既知の制約

- 対象は通常の YouTube ライブ視聴ページです。`/live_chat` のポップアウトは対象外です。
- YouTube または YouTubeLiveClock 側の DOM 構造が変わると、入力欄を取得できなくなる可能性があります。
- IME 変換中は誤動作防止のためホットキー切り替えを無効にしています。
