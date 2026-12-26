# 住まいとくらし みとおし帳（v1.0.3）

住宅ローン、教育費、建物の修繕、収入の変化（昇給・役職定年・再雇用・年金）をひとつの年表で試算するWebアプリです。

## 1. システム構成図

```mermaid
flowchart LR
  B["ブラウザ<br>GitHub Pages<br>計算はすべてここで実行"]
  G["GAS Webアプリ<br>Code.gs"]
  S[("スプレッドシート<br>会員・データ・公開設定")]
  D[("Google Drive<br>写真・映像・控え")]
  P["スクリプト プロパティ<br>APIキー・ADMIN_EMAILS"]
  A["Gemini API / Gemini TTS"]
  E["Google Earth Studio<br>YouTube・Driveの映像"]
  B -- "POST（text/plain のJSON）" --> G
  G --> S
  G --> D
  G --- P
  G -- "第1→第2→第3キー" --> A
  E -- "URLで埋め込み" --> B
```

### スプレッドシート設計（`setup` が自動で作ります）

| シート | カラム |
|---|---|
| Users | userId, email, nickname, passHash, salt, mustChange, tempHash, tempSalt, tempExpires, status, settings, agreedAt, createdAt, lastLoginAt |
| Sessions | tokenHash, userId, createdAt, expiresAt |
| Plans | planId, userId, title, visibility, shareToken, json, createdAt, updatedAt |
| Shares | shareId, planId, ownerId, email, label, active, createdAt |
| Files | fileId, userId, planId, kind, name, mime, driveId, size, createdAt |
| AiLog | at, userId, action, model, keyNo, status |

- `visibility` は `private`（既定）/ `link` / `members` / `selected`。
- パスワード、仮パスワード、ログイントークンは元の値を保存せず、ハッシュだけを保存します。
- スプレッドシートには会員の年収なども入ります。**共有設定は変えず、自分だけが開ける状態にしてください。**

## 2. スクリプト プロパティ一覧

| キー | 必須 | 内容 |
|---|---|---|
| `SPREADSHEET_ID` | 自動 | `setup` が作成して登録。既存のシートを使うなら先に入れておく |
| `DRIVE_FOLDER_ID` | 自動 | 写真・映像・控えの保存先フォルダ |
| `PASSWORD_PEPPER` | 自動 | パスワード保護用の値。**変えると全員ログインできなくなります** |
| `GEMINI_API_KEY_1` | 必須 | 第1優先のAPIキー |
| `GEMINI_API_KEY_2` | 任意 | 第2優先 |
| `GEMINI_API_KEY_3` | 任意 | 第3優先 |
| `ADMIN_EMAILS` | 必須 | 管理者のメール。複数はカンマ区切り |
| `APP_URL` | 推奨 | 公開したURL。仮パスワードのメールに載ります |
| `CARBON_ACCESS` | 任意 | 鍵付きモードの開放範囲。`admin`（既定）か `all` |
| `AI_DAILY_LIMIT` | 任意 | 1人1日あたりのAI利用回数の目安。既定は80（読み上げは別枠） |
| `MODEL_HELIUM` `MODEL_NEON` `MODEL_CARBON` `MODEL_LITE` `MODEL_TTS` `MODEL_TTS_BACKUP` | 任意 | モデル名が変わったときの差し替え用 |

モデルの既定値：

| 画面のモード | 最初に使うモデル | 使えないとき |
|---|---|---|
| 自動モード | 質問に応じて `gemini-helium` か `gemini-4-neon` | helium → lite |
| 日々の暮らしをサポート（既定） | `gemini-helium` | `gemini-3.5-flash-lite` |
| 詳細な分析 | `gemini-4-neon` | helium → lite |
| コードと複雑な作業（鍵付き） | `gemini-4-carbon` | helium → lite |
| 読み上げ | `gemini-3.8-flash-tts` | `gemini-3.8-flash-lite-tts` → 端末の声 |

- 各モデルを第1→第2→第3キーの順に試し、すべて使えなければ次のモデルへ進みます。上限に達したキーは5分休ませます。
- **NeonとCarbonは有料枠のAPIキーが必要です。** 無料枠のキーではヘリウムが答えます。
- 同じGoogle Cloudプロジェクトのキーを3つ並べても、上限は共通なので切り替えの効果がありません。プロジェクトを分けてください。

## 3. ディレクトリ構成

```
kurashi-mitooshi/
├─ index.html
├─ styles.css
├─ config.js            … GAS URL・バージョン・環境切り替え
├─ js/
│  ├─ engine.js         … 計算（ローン・教育費・修繕・収入）
│  ├─ ui.js             … 共通部品
│  ├─ charts.js         … 年表とグラフ
│  ├─ api.js            … GASとの通信
│  ├─ voice.js          … 音声入力・読み上げ
│  ├─ auth.js           … 登録・ログイン・パスワード
│  ├─ plan-input.js     … 入力画面
│  ├─ plan-result.js    … 結果画面
│  ├─ assist.js         … 写真・声からの登録、相談
│  ├─ stage.js          … Google Earth Studioの映像
│  ├─ share.js          … 公開範囲・LINE共有・公開の管理
│  ├─ settings.js       … 設定・管理者画面
│  ├─ guide.js          … 使い方
│  └─ app.js            … 画面の切り替え
└─ gas/                 … GASに貼る（GitHubに置いても秘密の値は入っていません）
   ├─ Code.gs
   └─ appsscript.json
```

## 4. セットアップ

### A. GAS
1. <https://script.google.com> で新しいプロジェクトを作ります。
2. ［プロジェクトの設定］で「appsscript.json をエディタで表示する」をオンにします。
3. `Code.gs` と `appsscript.json` の中身を、`gas/` のものに全部置き換えます。
4. 関数 `setup` を選んで実行し、権限を許可します。スプレッドシートとフォルダが作られます。
5. ［プロジェクトの設定］→［スクリプト プロパティ］に `GEMINI_API_KEY_1`、`ADMIN_EMAILS`、`APP_URL` を入れます。
6. ［デプロイ］→［新しいデプロイ］→ 種類は「ウェブアプリ」。実行するユーザーは**自分**、アクセスできるユーザーは**全員**。
7. `https://script.google.com/macros/s/…/exec` をコピーします。開いて `"ok":true` と出れば成功です。

### B. GitHub Pages
1. `config.js` の `production` の `GAS_URL` に、コピーしたURLを貼ります。
2. リポジトリ `kurashi-mitooshi` を作り、`index.html` が一番上の階層になるように全ファイルを置きます。
3. ［Settings］→［Pages］→ Branch を `main` / `(root)` にします。
4. `https://kenken6291.github.io/kurashi-mitooshi/` を開き、`ADMIN_EMAILS` のメールで会員登録します。

### C. あとから直すとき
- **Code.gs を変えたら**、［デプロイを管理］→ 鉛筆 →［バージョン：新バージョン］→［デプロイ］。保存だけでは反映されません。「新しいデプロイ」を選ぶとURLが変わります。
- スクリプト プロパティの変更は、デプロイし直さなくても反映されます。
- 画面を変えたら `config.js` の `VERSION` と、`index.html` の `?v=1.0.3` の数字を上げてください。古い画面が残らず、ログイン画面で版を確認できます。
- `cleanUp` を時間主導型トリガーで1日1回動かすと、期限切れのログインと古い記録が片付きます。

### うまくいかないとき

| 症状 | 確認すること |
|---|---|
| サーバーから正しい返事がありません | デプロイの「アクセスできるユーザー」が「全員」か |
| メールが届かない | 迷惑メール。無料のGoogleアカウントは1日の送信数に上限があります |
| この操作には対応していません | Code.gs を新バージョンでデプロイしたか |
| AIが使えない | 管理画面の「APIキーとメール」「AIの利用記録」 |
| 自分のPCで開くとつながらない | localhost では `staging` のURLを使います。`config.js` の `ENV` で固定できます |

## 5. 計算の根拠

- 幼稚園〜高校：文部科学省「令和7年度 子供の学習費調査」（2026年12月23日公表）。塾・習い事などの学校外活動費を分けて計算します。
- 大学：国立は標準額、私立は「令和7年度入学者に係る学生納付金等調査」の初年度総計をもとにした目安です。入学料と毎年の額への分け方は概算です。
- 保育園・専門学校・大学院・仕送りは仮の値です。画面の「教育費の単価表」で直せます。
- 年金の繰上げは1か月0.4%減（1962年4月2日以降生まれ）、繰下げは0.7%増です。
- 変動金利は5年ルール・125%ルールのあり／なしに対応し、払いきれない利息と最終回の一括返済も計算します。
- 手取り、金利の上がり方、修繕費の初めの値は仮の設定です。
