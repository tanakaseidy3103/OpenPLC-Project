# セットアップ手順

対象環境：Windows 11（Git Bash または PowerShell）。他の OS でも同じコマンドで動作する想定ですが、確認は Windows でのみ行っています。

## 1. 必要なもの

| ソフトウェア | 確認した版 | 用途 |
|---|---|---|
| Python | 3.11.18 | バックエンドとテスト |
| Node.js / npm | v26.13.0 / 11.20.0 | ダッシュボード |
| Docker Desktop | 29.9.2 | OpenPLC Runtime v4（任意） |
| Microsoft Edge | 任意 | Playwright によるスクリーンショット（任意） |

## 2. Python 環境

```sh
py -3.11 -m venv backend/.venv
backend/.venv/Scripts/python -m pip install fastapi==0.115.6 "uvicorn[standard]==0.32.1" pytest==8.3.4 httpx==0.28.1 python-multipart==0.0.20
```

> `python-multipart` は、`POST /api/runtime/upload`（ファイル送信）に必要です。

## 3. ダッシュボード

```sh
cd frontend
npm install
npm test          # 単体テスト
npx tsc -b        # 型検査
npm run build     # 本番ビルド
npm run dev       # 開発サーバー（http://localhost:5173）
```

開発サーバーの `/api` と `/ws` の転送先は、環境変数 `AIPLC_BACKEND` で変更できます（既定値は `http://127.0.0.1:8000`）。

## 4. 環境変数

雛形は [`.env.example`](../.env.example) にあります。バックエンドは `.env` を自動で読み込まないため、必要な値は **ターミナルで export（PowerShell では `$env:NAME = "..."`）** してから起動してください。

| 変数 | 既定値 | 説明 |
|---|---|---|
| `PLC_MODE` | `simulation` | `simulation` または `openplc` |
| `DB_PATH` | `backend/data/aiplc.db` | SQLite の場所（Git 管理外） |
| `LOG_LEVEL` | `INFO` | ログの詳細度 |
| `OPENPLC_URL` | `https://127.0.0.1:8443` | Runtime の HTTPS アドレス |
| `OPENPLC_USERNAME` / `OPENPLC_PASSWORD` | 未設定 | Runtime の利用者（engineer または admin）。**コードや Git に書かない** |
| `OPENPLC_CA_FILE` | 未設定 | 自己署名証明書のパス（推奨） |
| `OPENPLC_VERIFY_TLS` | `true` | `false` で TLS 検証を無効化（実験のみ） |
| `OPENPLC_TIMEOUT_S` | `5` | 1 回の通信の制限時間（秒） |

## 5. バックエンドの起動

```sh
# simulation（既定）
backend/.venv/Scripts/python -m uvicorn backend.app.main:create_app --factory --port 8000

# openplc（環境変数を先に設定しておく）
PLC_MODE=openplc OPENPLC_URL=https://127.0.0.1:8443 OPENPLC_USERNAME=... OPENPLC_PASSWORD=... \
OPENPLC_CA_FILE=/path/outside/repo/runtime-cert.pem \
backend/.venv/Scripts/python -m uvicorn backend.app.main:create_app --factory --port 8000
```

起動後は次で確認できます。

```sh
curl http://127.0.0.1:8000/api/health
curl http://127.0.0.1:8000/api/config     # 秘密情報は表示されない
curl http://127.0.0.1:8000/api/runtime
```

## 6. OpenPLC Runtime v4 の準備（任意）

公式イメージ（`ghcr.io/autonomy-logic/openplc-runtime`）を Docker で起動します。Web UI はありません。

```sh
docker run -d --name openplc-rt -p 8443:8443 \
  --cap-add=SYS_NICE --cap-add=SYS_RESOURCE \
  ghcr.io/autonomy-logic/openplc-runtime:latest

# 起動完了を待つ（ログに "Running on https://..." が出るまで）
docker logs --tail 5 openplc-rt
```

**最初の利用者を作成**します（以降の利用者は JWT が必要です）。パスワードは環境変数などで渡し、履歴やファイルに残さないでください。

```sh
curl -sk -X POST https://127.0.0.1:8443/api/create-user \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"$AIPLC_USER\",\"password\":\"$AIPLC_PASS\",\"role\":\"admin\"}"
```

自己署名証明書を、リポジトリの外へコピーします。

```sh
docker cp openplc-rt:/workdir/webserver/certOPENPLC.pem /path/outside/repo/runtime-cert.pem
```

> 注意：`role` の `admin` は、開発用に限ってください。運用では `engineer`（開始・停止・送信）を使い、必要最小限の権限にします。

## 7. 統合テスト（実 Runtime）

Runtime が起動していて、利用者が作成済みの状態で実行します。

```sh
OPENPLC_INTEGRATION=1 OPENPLC_URL=https://127.0.0.1:8443 \
OPENPLC_USERNAME=... OPENPLC_PASSWORD=... OPENPLC_CA_FILE=/path/outside/repo/runtime-cert.pem \
backend/.venv/Scripts/python -m pytest -m integration -v
```

このテストは次を確認します（実行結果は [TEST_REPORT.md](TEST_REPORT.md)）。

- ping と状態の取得
- 認証の失敗（誤ったパスワード）が `OpenPlcAuthError` になること
- 接続できない Runtime が `PlcUnavailable` になること
- 開始（プログラム未ロード時は `START:OK` だが RUNNING にはならない）
- 停止（プログラム未ロード時は `STOP:ERROR` で拒否される）
- 生の `main.st` を ZIP にしたものは、コンパイルが `FAILED` になること（OpenPLC Editor の生成物が必要）

## 8. テストの実行

```sh
# バックエンド（統合テストは自動で除外される）
backend/.venv/Scripts/python -m pytest -v

# 制御エンジン（ST と同じシナリオ）
cd rules && python -m unittest -v
```

## 9. スクリーンショットの取得（任意）

Playwright はプロジェクトの依存関係に含めていません。作業ディレクトリの外に導入してください。

```sh
# 例：作業用フォルダで
npm i playwright@1.49.1
BASE_URL=http://localhost:5173 API_URL=http://127.0.0.1:8000 \
BROWSER_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
node docs/tools/capture-screenshots.mjs
```

> `docs/tools/capture-screenshots.mjs` は、`playwright` を **スクリプトと同じ階層** から解決します。
> 別の場所に導入した場合は、スクリプトをその作業フォルダにコピーして実行してください。

## 10. トラブルシューティング

| 症状 | 原因と対処 |
|---|---|
| `[Errno 10048] ... only one usage of each socket address` | ポート 8000 が別のプロセスに使われています。既存のプロセスを確認するか、`--port 8100` を使い、`AIPLC_BACKEND` で転送先を変えてください。 |
| `python.exe ... An Application Control policy has blocked this file` | Windows のアプリケーション制御（WDAC など）が、仮想環境の Python をブロックしています。セキュリティ管理者に確認してください。回避はしないでください。 |
| `503 ... 接続できません` | Runtime が起動していない、またはアドレス（既定 `https://127.0.0.1:8443`）が違います。`docker ps` で確認してください。 |
| `502 ... 認証` | 利用者名・パスワードが違う、または `OPENPLC_USERNAME/PASSWORD` が未設定です。 |
| `409 ... 操作を拒否` | Runtime が操作を拒否しました（例：プログラム未ロードでの `STOP:ERROR`）。 |
| TLS の検証エラー | `OPENPLC_CA_FILE` に、Runtime の証明書（`certOPENPLC.pem`）を指定してください。 |
| `Permission denied` で `npm` や Python が実行できない | 上記のアプリケーション制御、またはアンチウイルスのブロックです。 |
