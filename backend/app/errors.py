"""Erros de PLC com o código HTTP correspondente. Nunca há fallback silencioso para simulação."""


class PlcError(RuntimeError):
    status_code = 500


class PlcUnavailable(PlcError):
    """OpenPLC Runtime inacessível (conexão recusada, DNS, timeout, Runtime parado)."""

    status_code = 503


class PlcNotSupported(PlcError):
    """Operação que não existe no modo ativo (ex.: forçar entradas no modo OpenPLC)."""

    status_code = 409


class PlcRejected(PlcError):
    """O Runtime respondeu, mas recusou a operação (ex.: start com switch em STOP)."""

    status_code = 409


class OpenPlcAuthError(PlcError):
    """Credenciais do Runtime ausentes ou recusadas (ou perfil sem permissão)."""

    status_code = 502


class OpenPlcProtocolError(PlcError):
    """Resposta inesperada do Runtime (formato, código HTTP 5xx)."""

    status_code = 502
