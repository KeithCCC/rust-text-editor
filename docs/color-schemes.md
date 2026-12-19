# カラースキームと文字サイズ

編集本文またはプレビューにマウスを置き、Ctrlを押しながらホイールを上へ回すと文字が大きく、下へ回すと小さくなります。編集とプレビューは個別に変更でき、次回起動時にも保持します。編集は10～28px、プレビューは10～30pxです。Ctrlなしでは通常のスクロールです。

「表示 → 表示設定」のカラースキームで背景、本文、見出し、リンク、コード、引用、表の色を変更できます。色は編集とプレビューの両方に反映されます。ライト／ダークの配色を個別に編集でき、使用する配色は「表示」のテーマ設定で決まります。システムテーマではOSの明暗に合わせます。

- 色のボタンで選択するか、入力欄に `#fff8ed`、`rgb(30, 40, 50)`、`navy` などのCSS色を入力します。有効な値を即時反映し、不正な入力はフォーカスを外すと元の値に戻します。
- **プリセット** から **Default**（標準）、桜（ピンク）、若竹（グリーン）、瑠璃（ブルー）、琥珀（セピア）、藤（パープル）、オーロラ（多色）を選べます。ライトとダークの配色が一緒に切り替わり、使用中のテーマと文字サイズはそのままです。
- 名前や色を変更したり、独自の配色を読み込んだりすると **カスタム** と表示されます。別のプリセットを試した後でも「カスタム」で最後の独自配色に戻れます。複数の配色を残すには、それぞれ「JSONを保存」で保存してください。
- **見出し1〜6（H1〜H6）** で各レベルの色を個別に設定できます。「見出し（共通）・表ヘッダー文字」を変更すると全レベルを同じ色に揃え、その後H1〜H6を個別に変更できます。
- 表示設定は現在表示中の配色で開きます。「編集する配色」でライト／ダークを選ぶと画面のテーマも切り替わるため、編集中の色をその場で確認できます。OSの明暗に合わせる場合は「表示 → システムテーマ」に戻してください。
- **JSONを保存** はライト／ダーク両方の配色を1ファイルに保存します。
- **JSONを読み込む** は保存した配色を復元します。不正なファイルでは現在の配色を保持します。
- **CSSを読み込む** は対応するCSS変数の色を取り込みます。取り込んだ色もJSONへ保存できます。

## CSSの形式

[サンプルCSS](examples/color-scheme.css)を使用できます。`:root` または `.app-shell` は両方の配色へ適用し、`.app-shell[data-theme="light"]` と `.app-shell[data-theme="dark"]` はテーマ別の色を指定します。テーマ属性だけのセレクターも使用できます。対応セレクターの詳細度と記述順を考慮します。

```css
:root {
  --preview-bg: #fff8ed;
  --preview-text: #332b24;
  --preview-link: #216078;
}
.app-shell[data-theme="dark"] {
  --preview-bg: #24211e;
  --preview-text: #eee5d9;
  --preview-link: #8dc9dc;
}
```

| 対象 | CSS変数 / JSONのキー |
|---|---|
| 背景 | `--preview-bg` / `background` |
| 本文 | `--preview-text` / `text` |
| 見出し | `--preview-heading` / `heading` |
| 見出し1〜6 | `--preview-heading-1` 〜 `--preview-heading-6` / `heading1` 〜 `heading6` |
| リンク | `--preview-link` / `link` |
| リンクのホバー | `--preview-link-hover` / `linkHover` |
| 区切り線 | `--preview-rule` / `rule` |
| コード背景 | `--preview-code-bg` / `codeBackground` |
| コード文字 | `--preview-code-text` / `codeText` |
| コード枠線 | `--preview-code-border` / `codeBorder` |
| 表ヘッダー | `--preview-table-head` / `tableHeader` |
| 表の枠線 | `--document-table-border` / `tableBorder` |
| 引用 | `--document-quote` / `quote` |

`--border` と `--quote` も表の枠線・引用の互換名として取り込めます。色を指定しない項目は現在の値を保持します。CSSの読み込み対象は配色用変数です。一般のレイアウト指定、`@media`、`@import`、`!important`、`var()` は対応しません。フラットなルールと直接の色指定を使用してください。

## JSONの形式

トップレベルに `version: 1`、`name`（100文字以内）、`light`、`dark` を持ちます。`light` と `dark` の値はCSS色の文字列です。従来の12キーに見出し色の`heading1`〜`heading6`を加えた18キーを保存します。旧JSONで見出しレベルのキーがない場合は`heading`の色を引き継ぎます。UIから保存したJSONをテンプレートとして使用できます。

CSSでは`--preview-heading`で全レベルの基準色を取り込み、`--preview-heading-1`〜`--preview-heading-6`でレベルごとの色を指定します。

---

Use **Ctrl + mouse wheel** over the editor or preview to resize that pane's text. Sizes and custom palettes persist across launches.

Open **View → Display settings** and choose **Default**, Sakura, Bamboo, Lapis, Amber, Wisteria, or Aurora from **Preset**. Each choice sets both light and dark colors for the editor and preview. Your theme and text sizes stay the same. **Custom** recalls your last edited or imported scheme.

Save and load both palettes as JSON, or import palette variables from the [sample CSS](examples/color-scheme.css). CSS import accepts flat `:root`, `.app-shell`, and light/dark `[data-theme]` rules with literal colors. It skips layout rules and does not support nested at-rules.
