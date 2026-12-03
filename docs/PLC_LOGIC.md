# PLC ロジック（改札）

対象：`plc/catraca/pous/programs/main.st`（OpenPLC Editor 4.3.3 のプロジェクト）。
Python 版：`rules/turnstile.py`。共有シナリオ：`plc/scenarios/catraca.json`。

## 1. ST プログラム

```st
PROGRAM main
  VAR
    RFID_AUTHORIZED : BOOL;   (* パルス: バックエンドが検証したカード *)
    EMERGENCY_ACTIVE : BOOL;  (* 運用上のロック *)
    PASSAGE_SENSOR : BOOL;    (* 人が改札を通過した *)
    GATE_UNLOCK : BOOL;       (* 出力: 改札を解錠 *)
    card_edge : R_TRIG;
    unlock_timeout : TON;
  END_VAR

card_edge(CLK := RFID_AUTHORIZED);

  (* 優先リセット: 施錠条件はカードより優先する *)
  IF EMERGENCY_ACTIVE OR PASSAGE_SENSOR OR unlock_timeout.Q THEN
    GATE_UNLOCK := FALSE;
  ELSIF card_edge.Q THEN
    GATE_UNLOCK := TRUE;
  END_IF;

  unlock_timeout(IN := GATE_UNLOCK, PT := T#5s);
END_PROGRAM
```

- `GATE_UNLOCK` は初期値 FALSE（起動直後は施錠）。
- `card_edge`（R_TRIG）は `RFID_AUTHORIZED` の立ち上がりだけを検出する。
- `unlock_timeout`（TON）は `GATE_UNLOCK` が TRUE の間だけ計時する。

## 2. 要件と検証

| # | 要件 | ST での実装 | Python での実装 | 検証 |
|---|---|---|---|---|
| 1 | RFID_AUTHORIZED の立ち上がりで解錠 | `card_edge.Q` → `GATE_UNLOCK := TRUE` | `card_edge = rfid and not _prev_card` | `test_authorized_card_unlocks_and_holds` |
| 2 | GATE_UNLOCK が TRUE になる | 同上 | `gate_unlock = True` | シナリオ `cartao_autorizado_libera_e_expira` |
| 3 | PASSAGE_SENSOR で施錠 | 優先リセット | `passage_sensor` → FALSE | `test_passage_relocks`, `passagem_trava_imediatamente` |
| 4 | EMERGENCY_ACTIVE で即施錠 | 優先リセット | `emergency_active` → FALSE | `test_emergency_relocks`, `emergencia_trava_catraca_liberada` |
| 5 | 設定時間後に施錠（5 s） | `unlock_timeout.Q` | `now - _unlocked_since >= 5.0` | `test_timeout_relocks`, シナリオ（t=7） |
| 6 | 非常停止が最優先 | `IF` の先頭条件 | 同じ `if` の先頭 | `test_emergency_has_priority_over_passage_and_card`, `emergencia_tem_prioridade_sobre_passagem_e_cartao` |
| 7 | 起動直後は施錠 | 初期値 FALSE | 初期値 `gate_unlock=False` | `test_starts_locked`, `test_starts_locked_without_any_input` |
| 8 | RFID の繰り返しで誤遷移しない | R_TRIG（立ち上がりのみ） | `_prev_card` で立ち上がりのみ | `test_repeated_swipes_while_open_do_not_extend_timeout`, `test_card_held_high_through_passage_does_not_reopen`, `pulsos_repetidos_nao_estendem_tempo`, `cartao_mantido_com_passagem_nao_reabre` |

## 3. 状態遷移

```mermaid
stateDiagram-v2
    [*] --> 施錠
    施錠 --> 解錠: RFID 立ち上がり（非常停止・通過が無効のとき）
    解錠 --> 施錠: 通過センサー
    解錠 --> 施錠: 非常停止 ON
    解錠 --> 施錠: 5 秒経過（TON.Q）
    施錠 --> 施錠: 非常停止 ON / カード保持（再開放しない）
    解錠 --> 解錠: RFID の追加パルス（タイマーは延長されない）
```

## 4. Python 版との対応

Python 版はスキャンごとに次の順で計算します。ST の評価順序に合わせています。

1. `card_edge` を、前回の入力と比べて求める（R_TRIG）。
2. `timeout` を、**前回のサイクルの** 解錠開始時刻から求める（TON の Q の遅延に対応）。
3. `if emergency or passage or timeout` で施錠、そうでなければ `card_edge` で解錠。
4. 施錠中は計時を止め、解錠した瞬間に計時を始める。

シナリオ実行（`rules/test_scenarios.py`）は、20 ms 周期で入力を与えて出力を比べます。

## 5. 未検証の事項

- ST を OpenPLC でコンパイル・実行した確認は、このセッションでは実施していません（`openplc-cli` が環境にないため）。
- 上の表は **ソースコードの読みと Python 版のテスト** に基づきます。OpenPLC 上での実行結果ではありません。
- 手動の確認手順は [validacao-openplc.md](validacao-openplc.md) にあります。
