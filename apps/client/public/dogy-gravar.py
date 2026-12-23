"""Grava uma chamada e guarda no seu Dogy. Para quem já usa Python no Windows.

Leia antes de usar: este arquivo é texto puro e faz só o que está escrito aqui.

  1. Prepare uma vez, na pasta que você quiser:
       python -m venv gravador
       gravador\\Scripts\\python -m pip install soundcard soundfile
  2. Rode quando a chamada começar:
       gravador\\Scripts\\python dogy-gravar.py

Ele pede o código de conexão criado no Dogy (Configurações, Extensão do navegador) e não
guarda esse código. Grava todos os sons do computador e, se você quiser, o microfone. Só
começa quando você confirma que avisou os participantes. Só fala com o endereço do código.
Se a empresa não permite Python, peça à TI: este arquivo não contorna nenhum bloqueio.

Licença AGPL-3.0, como o Dogy.
"""

import json
import re
import sys
import threading
import time
import uuid
from datetime import datetime, timezone
from getpass import getpass
from pathlib import Path
from queue import Empty, Queue
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

TAXA = 48_000
BLOCO = TAXA // 10  # um décimo de segundo
ATRASO_MAXIMO = 10  # blocos: um segundo
LIMITE = 100 * 1024 * 1024
MENSAGENS = {
    401: "O código venceu ou foi revogado. Crie outro no Dogy.",
    403: "Você não pode criar neste espaço.",
    404: "Este Dogy ainda não aceita a extensão. Peça para atualizar.",
    413: "A gravação passou do tamanho que o Dogy aceita.",
    429: "Muitas chamadas seguidas. Espere um minuto.",
}


class Aviso(Exception):
    """Com a mensagem pronta para a pessoa."""


class SemDesvio(HTTPRedirectHandler):
    """O código só vai para o endereço que veio com ele."""

    def redirect_request(self, *_):
        return None


def ler_codigo(texto):
    partes = re.fullmatch(r"(https?://[^/#\s]+)#(dogy_pat_[\w-]{43})", texto.strip())
    if not partes:
        raise Aviso("Este código não parece completo. Copie de novo no Dogy.")
    return partes.groups()


def chamar(ligacao, acao, corpo=b"{}", tipo="application/json"):
    endereco, token = ligacao
    pedido = Request(
        f"{endereco}/api/dogy/extension/{acao}",
        data=corpo,
        headers={"Authorization": f"Bearer {token}", "Content-Type": tipo},
    )
    try:
        with build_opener(SemDesvio).open(pedido, timeout=300) as resposta:
            return json.load(resposta)["data"]
    except HTTPError as erro:
        raise Aviso(MENSAGENS.get(erro.code, "O Dogy não conseguiu guardar.")) from None
    except (URLError, OSError):
        raise Aviso("Não consegui falar com o Dogy. Confira se ele está ligado.") from None


def guardar(ligacao, espaco, titulo, inicio, arquivo):
    if arquivo.stat().st_size > LIMITE:
        raise Aviso(MENSAGENS[413])
    divisa = uuid.uuid4().hex
    campos = {"spaceId": espaco, "title": titulo, "startsAt": inicio.isoformat()}
    corpo = "".join(
        f'--{divisa}\r\nContent-Disposition: form-data; name="{nome}"\r\n\r\n{valor}\r\n'
        for nome, valor in campos.items()
    )
    corpo += (
        f'--{divisa}\r\nContent-Disposition: form-data; name="file"; filename="chamada.ogg"\r\n'
        "Content-Type: audio/ogg\r\n\r\n"
    )
    dados = corpo.encode() + arquivo.read_bytes() + f"\r\n--{divisa}--\r\n".encode()
    chamar(ligacao, "recording", dados, f"multipart/form-data; boundary={divisa}")


def ouvir(aparelho, fila, parar, falhas):
    try:
        with aparelho.recorder(samplerate=TAXA, channels=2, blocksize=BLOCO) as entrada:
            while not parar.is_set():
                fila.put(entrada.record(numframes=BLOCO).mean(axis=1))
    except Exception as erro:  # o aparelho pode sumir no meio da chamada
        falhas.append(erro)
        parar.set()


def misturar(filas, arquivo, parar, falhas):
    import soundfile

    try:
        with soundfile.SoundFile(
            arquivo, "w", samplerate=TAXA, channels=1, format="OGG", subtype="OPUS"
        ) as saida:
            while not parar.is_set() or not filas[0].empty():
                try:
                    som = filas[0].get(timeout=0.5)
                except Empty:
                    continue
                for fila in filas[1:]:
                    # Os relógios dos aparelhos diferem um pouco: joga fora o atraso.
                    while fila.qsize() > ATRASO_MAXIMO:
                        fila.get()
                    try:
                        som = som + fila.get(timeout=0.2)
                    except Empty:
                        pass
                saida.write(som.clip(-1, 1))
    except Exception as erro:  # por exemplo, disco cheio
        falhas.append(erro)
        parar.set()


def mostrar_tempo(inicio, parar):
    while not parar.wait(1):
        segundos = int(time.monotonic() - inicio)
        print(f"\r● Gravando {segundos // 60:02}:{segundos % 60:02}  Enter para parar ", end="", flush=True)


def gravar(aparelhos, arquivo):
    parar, falhas = threading.Event(), []
    filas = [Queue() for _ in aparelhos]
    tarefas = [
        threading.Thread(target=ouvir, args=(aparelho, fila, parar, falhas), daemon=True)
        for aparelho, fila in zip(aparelhos, filas)
    ]
    tarefas.append(threading.Thread(target=misturar, args=(filas, arquivo, parar, falhas), daemon=True))
    for tarefa in tarefas:
        tarefa.start()
    threading.Thread(target=mostrar_tempo, args=(time.monotonic(), parar), daemon=True).start()
    try:
        input()
    except (KeyboardInterrupt, EOFError):
        pass
    parar.set()
    for tarefa in tarefas:
        tarefa.join(timeout=30)
    if falhas:
        print(f"\nA gravação parou antes da hora: {falhas[0]}")


def sim(pergunta):
    return input(f"{pergunta} (s/n) ").strip().lower() in ("s", "sim")


def escolher_espaco(espacos):
    if not espacos:
        raise Aviso("Você não tem espaços onde possa criar.")
    if len(espacos) == 1:
        return espacos[0]["id"]
    for numero, espaco in enumerate(espacos, 1):
        print(f"  {numero}. {espaco['name']}")
    while True:
        escolha = input("Guardar em qual espaço? Número: ").strip()
        if escolha.isdecimal() and 1 <= int(escolha) <= len(espacos):
            return espacos[int(escolha) - 1]["id"]


def principal():
    try:
        import soundcard
        import soundfile  # noqa: F401  (confere antes de gravar)
    except ImportError:
        raise Aviso("Faltam as bibliotecas. Veja o passo 1 no começo deste arquivo.") from None

    ligacao = ler_codigo(getpass("Código de conexão (não aparece enquanto você cola): "))
    espaco = escolher_espaco(chamar(ligacao, "status")["spaces"])
    agora = datetime.now()
    padrao = f"Chamada de {agora:%d/%m/%Y, %H:%M}"
    titulo = input(f"Título [{padrao}]: ").strip()[:300] or padrao
    alto_falante = soundcard.default_speaker()
    aparelhos = [soundcard.get_microphone(alto_falante.id, include_loopback=True)]
    if sim("Gravar também o seu microfone?"):
        aparelhos.append(soundcard.default_microphone())
    print(f"Vou gravar todos os sons que saem em: {alto_falante.name}")
    if not sim("Você já avisou os participantes que vai gravar?"):
        raise Aviso("Avise os participantes primeiro. Nada foi gravado.")

    arquivo = Path(f"dogy-chamada-{agora:%Y%m%d-%H%M%S}.ogg").resolve()
    inicio = datetime.now(timezone.utc)
    gravar(aparelhos, arquivo)
    if not arquivo.exists() or not arquivo.stat().st_size:
        raise Aviso("Nada foi gravado.")
    print("\nGuardando no Dogy...")
    while True:
        try:
            guardar(ligacao, espaco, titulo, inicio, arquivo)
            break
        except Aviso as erro:
            print(erro)
            if not sim("Tentar de novo?"):
                raise Aviso(f"A gravação continua no seu computador: {arquivo}") from None
    arquivo.unlink()
    print("Pronto. Abra Reuniões no Dogy para transcrever. A cópia deste computador foi apagada.")


if __name__ == "__main__":
    try:
        principal()
    except Aviso as aviso:
        sys.exit(f"\n{aviso}")
    except KeyboardInterrupt:
        sys.exit("\nCancelado.")
