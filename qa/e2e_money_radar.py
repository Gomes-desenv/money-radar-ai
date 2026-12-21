#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Suíte E2E — Money Radar AI (Python Playwright + Pillow).

Uso:
    python qa/e2e_money_radar.py
    python qa/e2e_money_radar.py --base-url http://127.0.0.1:8000 --no-server
    python qa/e2e_money_radar.py --headed --skip-static

Gera:
    qa/RELATORIO-E2E.json, qa/RELATORIO-E2E.md
    qa-artifacts/screenshots/*.png, qa-artifacts/logs/*.log
    qa-artifacts/relatorios/relatorio-e2e-<timestamp>.{json,md}

Código de saída: 0 = tudo PASS; 1 = há FAIL confirmado; 2 = só FAIL bloqueado (app incompleto).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

try:
    from PIL import Image, ImageChops, ImageStat
except Exception:  # pragma: no cover
    Image = None  # type: ignore

try:
    from playwright.sync_api import sync_playwright, Error as PWError, TimeoutError as PWTimeout
except Exception as exc:  # pragma: no cover
    print("ERRO: Playwright Python não está disponível:", exc)
    sys.exit(3)

ROOT = Path(__file__).resolve().parent.parent
QA_DIR = ROOT / "qa"
ART_DIR = ROOT / "qa-artifacts"
SHOTS_DIR = ART_DIR / "screenshots"
LOGS_DIR = ART_DIR / "logs"
REPORTS_DIR = ART_DIR / "relatorios"
DEFAULT_BASE = "http://127.0.0.1:8000"
DEFAULT_CHROME = Path(r"C:/Program Files/Google/Chrome/Application/chrome.exe")

WIDTHS = [320, 360, 390, 768, 1024, 1280, 1440]
HEIGHTS = {320: 640, 360: 740, 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900}

# ---------------------------------------------------------------------------
# Critérios (mesma numeração de qa/PLANO-DE-QA.md)
# ---------------------------------------------------------------------------
CRITERIA: list[dict[str, str]] = [
    # Técnicos
    {"id": "T-01", "cat": "Técnico", "prio": "P0", "title": "npm test passa (contrato, snapshot, demo, API/leads)"},
    {"id": "T-02", "cat": "Técnico", "prio": "P0", "title": "npm run typecheck passa sem erros"},
    {"id": "T-03", "cat": "Técnico", "prio": "P0", "title": "npm run build passa e gera dist/"},
    {"id": "T-04", "cat": "Técnico", "prio": "P0", "title": "Console limpo (sem pageerror, console.error ou falha de rede inesperada)"},
    {"id": "T-05", "cat": "Técnico", "prio": "P2", "title": "README completo em pt-BR, sem Nexora"},
    {"id": "T-06", "cat": "Técnico", "prio": "P2", "title": "Prints finais em docs/screenshots (>=5 PNGs, sem nomes Nexora)"},
    # Landing
    {"id": "L-01", "cat": "Landing", "prio": "P0", "title": "Landing carrega; marca Money Radar AI; hero com CTAs 'Criar meu mapa grátis' e 'Ver mapa de exemplo'"},
    {"id": "L-02", "cat": "Landing", "prio": "P1", "title": "Seções de valor: prévia do grafo, como funciona em 3 passos, o que a IA vê, comparativo melhor x pior, privacidade, FAQ, footer"},
    {"id": "L-03", "cat": "Landing", "prio": "P1", "title": "Planos Grátis x Pro, R$ 19,90/mês, aviso sem cobrança real; CTA de plano abre captura"},
    {"id": "L-04", "cat": "Landing", "prio": "P1", "title": "Prévia do grafo na landing renderiza pixels não vazios e expõe interação"},
    {"id": "L-05", "cat": "Landing", "prio": "P1", "title": "Identidade visual: tema claro, Fraunces + Manrope locais, símbolo próprio, favicon, scrollbar estilizada"},
    {"id": "L-06", "cat": "Landing", "prio": "P2", "title": "Metadados: title <=60 com marca, meta description 50-160, lang pt-BR"},
    {"id": "L-07", "cat": "Landing", "prio": "P2", "title": "Recursos locais (zero hosts externos) e peso inicial <= 2,5 MB"},
    # Wizard / geração
    {"id": "W-01", "cat": "Wizard", "prio": "P0", "title": "CTA abre wizard de 6 passos com progresso, Voltar e 'Usar exemplo completo'"},
    {"id": "W-02", "cat": "Wizard", "prio": "P0", "title": "Preenchimento manual completo dos 6 passos com máscara BRL e avanço até a revisão"},
    {"id": "W-03", "cat": "Wizard", "prio": "P1", "title": "Revisão: resumo em cartões, editar respostas, aviso de privacidade e botão 'Gerar meu mapa com IA'"},
    {"id": "W-04", "cat": "Wizard", "prio": "P0", "title": "Geração: tela de carregamento com etapas, modo demo sinalizado, mapa abre em <=45s e salva localmente"},
    {"id": "W-05", "cat": "Wizard", "prio": "P1", "title": "Erro da API: mensagem visível + 'Tentar novamente' e retry recupera o mapa"},
    # Mapa
    {"id": "M-01", "cat": "Mapa", "prio": "P0", "title": "Cabeçalho do mapa: marca, pílula 'Objetivo: ...', Meus mapas, Novo teste e selo Pro"},
    {"id": "M-02", "cat": "Mapa", "prio": "P0", "title": "Palco do grafo: canvas visível, pixels não vazios, tema claro e área dominante no desktop"},
    {"id": "M-03", "cat": "Mapa", "prio": "P1", "title": "Cabeçalho fixo e objetivo sempre visível após rolagem"},
    {"id": "M-04", "cat": "Mapa", "prio": "P0", "title": "Selecionar rota/etapa abre painel com título, qualidade, pontuação, resumo, resultado, etapas, riscos e ações"},
    {"id": "M-05", "cat": "Mapa", "prio": "P0", "title": "Alternar Melhor caminho <-> Pior caminho no painel atualiza o conteúdo"},
    {"id": "M-06", "cat": "Mapa", "prio": "P0", "title": "Modo lista acessível: 4 rotas, 12 etapas, seleção por teclado e volta ao grafo"},
    {"id": "M-07", "cat": "Mapa", "prio": "P1", "title": "Seções obrigatórias abaixo do palco presentes e preenchidas (insights, causas como hipóteses, cenário, comparação, pergunta, aviso)"},
    {"id": "M-08", "cat": "Mapa", "prio": "P1", "title": "Controles de zoom (+/-/enquadrar, roda, duplo clique) existem e alteram a visualização sem erro"},
    {"id": "M-09", "cat": "Mapa", "prio": "P2", "title": "Exportar/PDF aciona impressão e 'Copiar resumo' copia texto útil sem dados sensíveis na URL"},
    {"id": "M-10", "cat": "Mapa", "prio": "P2", "title": "'Reavaliar meu mapa' abre o wizard com os dados anteriores preenchidos"},
    # Persistência
    {"id": "P-01", "cat": "Persistência", "prio": "P0", "title": "Plano de 30 dias: 6-8 tarefas com checkboxes; marcar persiste após reload"},
    {"id": "P-02", "cat": "Persistência", "prio": "P1", "title": "Restauração automática do último mapa ao recarregar, sem clique"},
    {"id": "P-03", "cat": "Persistência", "prio": "P2", "title": "Conclusão do plano: 100% + comemoração discreta e estado persistido"},
    {"id": "P-04", "cat": "Persistência", "prio": "P0", "title": "Meus mapas: lista com objetivo, data, cenário, abrir e excluir"},
    {"id": "P-05", "cat": "Persistência", "prio": "P2", "title": "Excluir mapa em Meus mapas remove do histórico local"},
    # Pro / leads
    {"id": "PRO-01", "cat": "Pro/Leads", "prio": "P1", "title": "Paywall suave: Grátis x Pro no mapa, bloqueio sem esconder grafo, 'Desbloquear tudo' abre modal"},
    {"id": "PRO-02", "cat": "Pro/Leads", "prio": "P1", "title": "Modal Pro: benefícios, preço, aviso sem cobrança, e-mail rotulado, validação de e-mail inválido"},
    {"id": "PRO-03", "cat": "Pro/Leads", "prio": "P0", "title": "Lead: POST /api/leads 201, confirmação na UI, payload só email/goal/source, gravação local sanitizada"},
    {"id": "PRO-04", "cat": "Pro/Leads", "prio": "P1", "title": "Ativar modo Pro de demonstração local funciona, desbloqueia recursos e persiste após reload"},
    # Responsivo
    {"id": "R-320", "cat": "Responsivo", "prio": "P0", "title": "320 px: landing e mapa sem overflow horizontal; header/objetivo/CTAs visíveis; painel cabe na viewport"},
    {"id": "R-360", "cat": "Responsivo", "prio": "P1", "title": "360 px: landing e mapa sem overflow horizontal"},
    {"id": "R-390", "cat": "Responsivo", "prio": "P0", "title": "390 px: landing e mapa sem overflow horizontal; painel mobile cabe na viewport"},
    {"id": "R-768", "cat": "Responsivo", "prio": "P1", "title": "768 px: landing e mapa sem overflow horizontal"},
    {"id": "R-1024", "cat": "Responsivo", "prio": "P1", "title": "1024 px: landing e mapa sem overflow horizontal"},
    {"id": "R-1280", "cat": "Responsivo", "prio": "P2", "title": "1280 px: landing e mapa sem overflow horizontal"},
    {"id": "R-1440", "cat": "Responsivo", "prio": "P1", "title": "1440 px: landing e mapa sem overflow horizontal; palco do grafo dominante"},
    # Acessibilidade
    {"id": "A-01", "cat": "Acessibilidade", "prio": "P1", "title": "Estrutura semântica: lang pt-BR, 1 h1 visível, landmarks, imagens com alt, botões/links nomeados"},
    {"id": "A-02", "cat": "Acessibilidade", "prio": "P1", "title": "Formulários rotulados (wizard e modal Pro) e erros anunciáveis"},
    {"id": "A-03", "cat": "Acessibilidade", "prio": "P0", "title": "Foco visível ao navegar por Tab na landing"},
    {"id": "A-04", "cat": "Acessibilidade", "prio": "P1", "title": "Teclado: Tab+Enter abre wizard, modo lista opera com Enter/Espaço, Esc fecha modal e devolve foco"},
    {"id": "A-05", "cat": "Acessibilidade", "prio": "P1", "title": "Contraste AA (>=4,5:1 normal; >=3:1 grande) em textos/botões principais"},
    {"id": "A-06", "cat": "Acessibilidade", "prio": "P1", "title": "prefers-reduced-motion: sem animações longas, landing e mapa legíveis/operáveis"},
    {"id": "A-07", "cat": "Acessibilidade", "prio": "P2", "title": "Alvos de toque no mobile 390: CTAs primários >=44px, botões só ícone >=40x40"},
    # Conteúdo / segurança
    {"id": "S-01", "cat": "Segurança/Conteúdo", "prio": "P0", "title": "Identidade limpa: sem Nexora/planner/openllm/vehicle-app em DOM, título, meta, HTML ou recursos; package name money-radar-ai"},
    {"id": "S-02", "cat": "Segurança/Conteúdo", "prio": "P1", "title": "Copy honesta: sem depoimentos/prova fabricada, contadores falsos, urgência falsa, promessa de retorno ou emoji foguete"},
    {"id": "S-03", "cat": "Segurança/Conteúdo", "prio": "P1", "title": "Aviso de educação financeira (footer e mapa) e causas como hipóteses, não diagnósticos"},
    {"id": "S-04", "cat": "Segurança/Conteúdo", "prio": "P1", "title": "Privacidade na coleta: sem CPF/senha/cartão, sem checkout real, avisos no wizard e planos"},
    {"id": "S-05", "cat": "Segurança/Conteúdo", "prio": "P1", "title": "Dados fora da URL/hash; rede só mesma origem e POSTs apenas para /api/analyze e /api/leads"},
    {"id": "S-06", "cat": "Segurança/Conteúdo", "prio": "P0", "title": "XSS refletido em objetivo/notas não executa no wizard/revisão"},
    {"id": "S-07", "cat": "Segurança/Conteúdo", "prio": "P0", "title": "XSS armazenado em localStorage adulterado não executa e não injeta elementos"},
]
CRITERIA_BY_ID = {c["id"]: c for c in CRITERIA}


def now_iso() -> str:
    return datetime.now().astimezone().isoformat(timespec="seconds")


def fold(value: Any) -> str:
    text = "" if value is None else str(value)
    text = unicodedata.normalize("NFD", text)
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return text.lower()


def rx(pattern: str, text: str, flags: int = re.I | re.S) -> bool:
    try:
        return re.search(pattern, fold(text), flags) is not None
    except re.error:
        return pattern.lower() in fold(text)


def find_rx(pattern: str, text: str, flags: int = re.I | re.S) -> list[str]:
    try:
        return [m.group(0) for m in re.finditer(pattern, fold(text), flags)]
    except re.error:
        return [pattern] if pattern.lower() in fold(text) else []


@dataclass
class Result:
    id: str
    status: str = "FAIL"
    blocked: bool = True
    details: list[str] = field(default_factory=list)
    evidence: list[str] = field(default_factory=list)
    error: str = ""
    duration_ms: int = 0
    steps: list[str] = field(default_factory=list)

    def to_dict(self, meta: dict[str, str]) -> dict[str, Any]:
        return {
            "id": self.id,
            "category": meta.get("cat", ""),
            "priority": meta.get("prio", ""),
            "title": meta.get("title", ""),
            "status": self.status,
            "blocked": self.blocked,
            "error": self.error,
            "details": self.details,
            "evidence": self.evidence,
            "duration_ms": self.duration_ms,
            "reproduction_steps": self.steps,
        }


class CheckFail(AssertionError):
    pass


class Runner:
    def __init__(self) -> None:
        self.results: dict[str, Result] = {}
        self.current: Result | None = None
        self.order: list[str] = []
        self._t0 = 0.0

    def begin(self, cid: str) -> Result:
        if cid not in CRITERIA_BY_ID:
            raise KeyError(f"critério desconhecido: {cid}")
        res = self.results.get(cid)
        if res is None:
            res = Result(id=cid)
            self.results[cid] = res
            self.order.append(cid)
        res.duration_ms = 0
        self.current = res
        self._t0 = time.time()
        return res

    def note(self, msg: str) -> None:
        if self.current is not None:
            self.current.details.append(str(msg))

    def check(self, cond: Any, fail_msg: str) -> None:
        if not cond:
            raise CheckFail(fail_msg)

    def _elapsed(self, res: Result) -> None:
        res.duration_ms = int((time.time() - self._t0) * 1000)
        self.current = None

    def run(self, cid: str, fn: Callable[[Result], Any], blocked_reason: str | None = None, steps: list[str] | None = None) -> bool:
        res = self.begin(cid)
        res.steps = steps or []
        if blocked_reason:
            res.status = "FAIL"
            res.blocked = True
            res.error = blocked_reason
            self._elapsed(res)
            return False
        try:
            out = fn()
            if out is False and not res.error:
                res.error = "verificação retornou False"
                res.status = "FAIL"
            elif not res.error or res.status != "FAIL":
                res.status = "PASS" if (out is not False) else "FAIL"
            if res.error:
                res.status = "FAIL"
                res.blocked = False
            if res.status == "PASS":
                res.blocked = False
            self._elapsed(res)
            return res.status == "PASS"
        except CheckFail as exc:
            res.status = "FAIL"
            res.blocked = False
            res.error = str(exc)
            self._elapsed(res)
            return False
        except Exception as exc:  # erro inesperado do teste
            res.status = "FAIL"
            res.blocked = False
            res.error = f"{type(exc).__name__}: {exc}"
            self._elapsed(res)
            return False

    def set(self, cid: str, passed: bool, *, details: list[str] | None = None, evidence: list[str] | None = None,
            blocked: bool = False, error: str = "", steps: list[str] | None = None) -> None:
        res = self.begin(cid)
        res.status = "PASS" if passed else "FAIL"
        res.blocked = blocked and not passed
        res.details = details or []
        res.evidence = evidence or []
        res.error = "" if passed else (error or "critério não atendido")
        res.steps = steps or []
        self._elapsed(res)

    def is_pass(self, cid: str) -> bool:
        res = self.results.get(cid)
        return bool(res and res.status == "PASS")

    def block_remaining(self, reason: str, ids: list[str] | None = None) -> None:
        for c in CRITERIA:
            cid = c["id"]
            if ids is not None and cid not in ids:
                continue
            if cid in self.results:
                continue
            res = Result(id=cid, status="FAIL", blocked=True, error=reason)
            self.results[cid] = res
            self.order.append(cid)

    def ordered_results(self) -> list[Result]:
        return [self.results[c["id"]] for c in CRITERIA if c["id"] in self.results]


R = Runner()


class State:
    def __init__(self) -> None:
        self.base_url = DEFAULT_BASE
        self.health: dict[str, Any] = {}
        self.api_mode = "demo"
        self.demo_report: dict[str, Any] = {}
        self.static: dict[str, Any] = {}
        self.app_ready = False
        self.app_state = "nao_executado"
        self.console_errors: list[dict[str, Any]] = []
        self.expected_console: list[dict[str, Any]] = []
        self.http_errors: list[dict[str, Any]] = []
        self.expected_http: list[dict[str, Any]] = []
        self.expect_lead_400 = False
        self.expect_analyze_502 = False
        self.external_requests: list[str] = []
        self.requests: list[dict[str, Any]] = []
        self.responses: list[dict[str, Any]] = []
        self.screenshots: list[str] = []
        self.notes: list[str] = []
        self.flow: dict[str, Any] = {}
        self.audit: dict[str, Any] = {}
        self.unlabeled_controls: list[dict[str, Any]] = []
        self.unnamed_interactive: list[dict[str, Any]] = []
        self.images_without_alt: list[str] = []
        self.controls_seen: list[dict[str, Any]] = []
        self.storage_state: dict[str, Any] | None = None
        self.touch: list[dict[str, Any]] = []
        self.click_seq = 0
        self.lead_email = ""
        self.main_page = None
        self.main_context = None
        self.console_ignored = 0


S = State()


class ServerManager:
    def __init__(self, base_url: str, allow_start: bool = True) -> None:
        self.base_url = base_url.rstrip("/")
        self.allow_start = allow_start
        self.proc: subprocess.Popen[bytes] | None = None
        self.started = False
        self.log_path = LOGS_DIR / "server.log"
        self.log_file = None

    @staticmethod
    def health(base_url: str, timeout: float = 2.0) -> dict[str, Any] | None:
        try:
            req = urllib.request.Request(base_url.rstrip("/") + "/api/health", headers={"Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status != 200:
                    return None
                return json.loads(resp.read().decode("utf-8"))
        except Exception:
            return None

    def ensure(self) -> tuple[bool, str]:
        data = self.health(self.base_url)
        if data and data.get("ok"):
            self.started = False
            return True, "servidor já ativo em BASE_URL (reaproveitado)"
        if not self.allow_start:
            return False, f"nenhum servidor saudável em {self.base_url}/api/health e --no-server foi informado"
        LOGS_DIR.mkdir(parents=True, exist_ok=True)
        cmd_text = os.environ.get("QA_SERVER_CMD", "npm run dev")
        self.log_file = open(self.log_path, "wb")
        creationflags = 0
        if os.name == "nt":
            creationflags = getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
        env = dict(os.environ)
        env["AI_RATE_LIMIT_MAX"] = env.get("AI_RATE_LIMIT_MAX") or "200"
        env.pop("GEMINI_API_KEY", None)
        env.pop("GOOGLE_AI_API_KEY", None)
        self.proc = subprocess.Popen(
            ["cmd", "/d", "/s", "/c", cmd_text],
            cwd=str(ROOT),
            stdout=self.log_file,
            stderr=subprocess.STDOUT,
            stdin=subprocess.DEVNULL,
            env=env,
            creationflags=creationflags,
        )
        self.started = True
        deadline = time.time() + 75
        while time.time() < deadline:
            if self.proc.poll() is not None:
                return False, f"servidor encerrou durante a subida (exit {self.proc.returncode}); veja {self.log_path}"
            data = self.health(self.base_url, timeout=1.5)
            if data and data.get("ok"):
                return True, f"servidor iniciado pela QA com `{cmd_text}` (log em qa-artifacts/logs/server.log)"
            time.sleep(0.6)
        return False, "timeout aguardando /api/health após 75s; veja qa-artifacts/logs/server.log"

    def stop(self) -> None:
        if self.started and self.proc is not None:
            try:
                if os.name == "nt":
                    subprocess.run(["taskkill", "/PID", str(self.proc.pid), "/T", "/F"], capture_output=True, timeout=20)
                else:
                    self.proc.terminate()
                    self.proc.wait(timeout=10)
            except Exception:
                pass
        try:
            if self.log_file:
                self.log_file.close()
        except Exception:
            pass


# ---------------------------------------------------------------------------
# Scripts utilitários injetados
# ---------------------------------------------------------------------------
INIT_SCRIPT = r"""
(() => {
  window.__qaCopied = "";
  try {
    const stub = {
      writeText: async (t) => { window.__qaCopied = String(t); return undefined; },
      readText: async () => window.__qaCopied,
    };
    Object.defineProperty(navigator, "clipboard", { value: stub, configurable: true });
  } catch (e) {}
  window.__qaHooks = window.__qaHooks || {};
})();
"""

READY_JS = r"""
() => {
  const txt = (document.body && document.body.innerText) ? document.body.innerText.trim() : "";
  const loader = document.querySelector("#nx-loader");
  let loaderVisible = false;
  if (loader) {
    const cs = getComputedStyle(loader);
    const r = loader.getBoundingClientRect();
    loaderVisible = cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 0 && r.height > 0;
  }
  const title = document.title || "";
  const ready = /money radar/i.test(txt) && !loaderVisible && txt.length >= 40;
  const legacy = (/nexora/i.test(txt) && loaderVisible) || /nexora/i.test(title) || /nx-loader/.test(document.body ? document.body.innerHTML : "");
  const loadingStage = /lendo seus numeros|investigando causas|cultivando caminhos|destacando o melhor|gerando (seu|o) mapa/i.test(txt);
  return {ready, legacy, loaderVisible, loadingStage, txt: txt.slice(0, 400), title, href: location.href};
}
"""

TAG_CLICKABLE_JS = r"""
({pattern, nonce, kinds, rootSel, prefer}) => {
  const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const rx = new RegExp(pattern, "i");
  const prev = document.querySelectorAll("[data-qa-click]");
  prev.forEach((e) => e.removeAttribute("data-qa-click"));
  const root = rootSel ? document.querySelector(rootSel) : document;
  if (!root) return {found: false, count: 0, reason: "root ausente"};
  const sel = (kinds && kinds.length ? kinds : [
    "button", "a[href]", "[role='button']", "[role='link']", "[role='tab']", "[role='menuitem']",
    "[role='checkbox']", "[role='switch']", "[role='radio']", "[role='option']", "summary",
    "input[type='submit']", "input[type='button']", "label"
  ]);
  const els = Array.from(root.querySelectorAll(sel.join(",")));
  const vis = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 1 && r.height > 1;
  };
  const matches = [];
  for (const el of els) {
    if (!vis(el)) continue;
    if (rootSel && el.closest(rootSel) === null) continue;
    const raw = [el.innerText || el.value || "", el.getAttribute("aria-label") || "", el.getAttribute("title") || ""].join(" ").replace(/\s+/g, " ").trim();
    if (!raw || raw.length > 240) continue;
    if (rx.test(fold(raw))) matches.push({ el, raw });
  }
  if (!matches.length) {
    const all = Array.from(root.querySelectorAll("button,a,[role='button'],[role='tab'],[role='link'],summary,label"));
    const names = [];
    for (const el of all) {
      if (!vis(el)) continue;
      const raw = (el.innerText || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
      if (raw && names.length < 14) names.push(raw.slice(0, 44));
    }
    return { found: false, count: 0, available: names };
  }
  let pick = matches[0];
  if (prefer) {
    const prx = new RegExp(prefer, "i");
    const pref = matches.find((m) => prx.test(fold(m.raw)));
    if (pref) pick = pref;
  }
  pick.el.setAttribute("data-qa-click", nonce);
  return { found: true, count: matches.length, name: pick.raw.slice(0, 200), nonce };
}
"""

TAG_GRAPH_JS = r"""
({attr, minArea}) => {
  document.querySelectorAll("[" + attr + "]").forEach((e) => e.removeAttribute(attr));
  const vis = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 4 && r.height > 4;
  };
  const canvases = Array.from(document.querySelectorAll("canvas")).filter(vis).map((c) => {
    const r = c.getBoundingClientRect();
    return { el: c, kind: "canvas", w: Math.round(r.width), h: Math.round(r.height), area: Math.round(r.width * r.height), aria: c.getAttribute("aria-label") || "", cls: String(c.className || "").slice(0, 80), id: c.id || "", pointer: getComputedStyle(c).pointerEvents };
  }).filter((c) => c.area >= minArea).sort((a, b) => b.area - a.area);
  let pick = canvases[0] || null;
  if (!pick) {
    const svgs = Array.from(document.querySelectorAll("svg")).filter(vis).map((s) => {
      const r = s.getBoundingClientRect();
      return { el: s, kind: "svg", w: Math.round(r.width), h: Math.round(r.height), area: Math.round(r.width * r.height), nodes: s.querySelectorAll("path,circle,line,polyline,polygon,ellipse,g").length, aria: s.getAttribute("aria-label") || "", cls: String(s.className && s.className.baseVal != null ? s.className.baseVal : s.className || "").slice(0, 80), id: s.id || "", pointer: getComputedStyle(s).pointerEvents };
    }).filter((s) => s.area >= minArea && s.nodes >= 12).sort((a, b) => b.area - a.area);
    pick = svgs[0] || null;
  }
  if (!pick) {
    return { found: false, canvases: canvases.length, canvasesAll: document.querySelectorAll("canvas").length };
  }
  pick.el.setAttribute(attr, "1");
  const r = pick.el.getBoundingClientRect();
  let containerControls = 0;
  const sec = pick.el.closest("section,[role='region'],main,div");
  if (sec) containerControls = sec.querySelectorAll("button,[role='button'],a[href],input[type='range']").length;
  const cs = getComputedStyle(pick.el);
  return { found: true, kind: pick.kind, w: pick.w, h: pick.h, area: pick.area, aria: pick.aria, cls: pick.cls, id: pick.id, pointer: pick.pointer, nodes: pick.nodes || 0, containerControls, cursor: cs.cursor, rect: {left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom)} };
}
"""

OVERFLOW_JS = r"""
() => {
  const doc = document.documentElement;
  const body = document.body;
  const vw = window.innerWidth;
  const offenders = [];
  const vis = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 1 && r.height > 1;
  };
  const els = document.querySelectorAll("body *");
  for (const el of els) {
    if (["SCRIPT", "STYLE", "LINK", "META"].includes(el.tagName)) continue;
    if (!vis(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right <= vw + 1 && r.left >= -1) continue;
    let clipped = false;
    let p = el.parentElement;
    while (p && p !== body) {
      const pcs = getComputedStyle(p);
      if (/(hidden|clip|auto|scroll)/.test(pcs.overflowX) || /(hidden|clip)/.test(pcs.overflow)) { clipped = true; break; }
      p = p.parentElement;
    }
    if (clipped) continue;
    if (r.width > vw * 3 && r.height > 800) continue; // camada decorativa gigante
    offenders.push({ tag: el.tagName.toLowerCase(), cls: String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className || "").slice(0, 50), text: (el.innerText || "").replace(/\s+/g, " ").slice(0, 40), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) });
    if (offenders.length >= 12) break;
  }
  return {
    innerWidth: vw,
    docScrollWidth: doc.scrollWidth,
    bodyScrollWidth: body ? body.scrollWidth : 0,
    docOverflow: doc.scrollWidth - vw,
    bodyOverflow: body ? body.scrollWidth - vw : 0,
    offenders
  };
}
"""

# ---------------------------------------------------------------------------
# Helpers de página / rede
# ---------------------------------------------------------------------------
LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}


def _host(url: str) -> str:
    try:
        from urllib.parse import urlparse
        return (urlparse(url).hostname or "").lower()
    except Exception:
        return ""


def _path(url: str) -> str:
    try:
        from urllib.parse import urlparse
        return urlparse(url).path or "/"
    except Exception:
        return url


def attach_page(page, label: str) -> None:
    page.set_default_timeout(6000)
    page.set_default_navigation_timeout(30000)

    def on_console(msg):
        try:
            if msg.type != "error":
                return
            text = msg.text or ""
            loc = msg.location or {}
            url = loc.get("url", "") if isinstance(loc, dict) else ""
            ev = {"kind": "console.error", "label": label, "test": R.current.id if R.current else "-", "text": text[:400], "url": url}
            if S.expect_lead_400 and ("400" in text or "/api/leads" in url):
                S.expected_console.append(ev)
                return
            if S.expect_analyze_502 and ("502" in text or "/api/analyze" in url):
                S.expected_console.append(ev)
                return
            S.console_errors.append(ev)
        except Exception:
            pass

    def on_pageerror(err):
        try:
            S.console_errors.append({"kind": "pageerror", "label": label, "test": R.current.id if R.current else "-", "text": str(err)[:500]})
        except Exception:
            pass

    def on_request(req):
        try:
            url = req.url
            if url.startswith(("data:", "blob:", "about:")):
                return
            host = _host(url)
            if host and host not in LOCAL_HOSTS:
                if url not in S.external_requests:
                    S.external_requests.append(url)
            method = req.method.upper()
            rtype = req.resource_type
            if method not in ("GET", "HEAD", "OPTIONS") or rtype in ("xhr", "fetch"):
                post_keys = None
                post_data = None
                try:
                    post_data = req.post_data
                    if post_data:
                        parsed = json.loads(post_data)
                        if isinstance(parsed, dict):
                            post_keys = sorted(parsed.keys())
                except Exception:
                    pass
                entry = {"method": method, "url": url, "path": _path(url), "resource_type": rtype, "post_keys": post_keys,
                         "post": post_data[:1500] if isinstance(post_data, str) else None, "label": label,
                         "test": R.current.id if R.current else "-"}
                S.requests.append(entry)
        except Exception:
            pass

    def on_response(resp):
        try:
            status = resp.status
            url = resp.url
            if status < 400:
                return
            ev = {"status": status, "url": url, "path": _path(url), "label": label, "test": R.current.id if R.current else "-"}
            if status == 400 and _path(url) == "/api/leads" and S.expect_lead_400:
                S.expected_http.append(ev)
                return
            if status == 502 and _path(url) == "/api/analyze" and S.expect_analyze_502:
                S.expected_http.append(ev)
                return
            S.http_errors.append(ev)
        except Exception:
            pass

    def on_requestfailed(req):
        try:
            url = req.url
            failure = (req.failure or "")
            if "ERR_ABORTED" in failure or "NS_BINDING_ABORTED" in failure:
                return
            ev = {"kind": "requestfailed", "label": label, "test": R.current.id if R.current else "-", "url": url, "failure": failure}
            if S.expect_analyze_502 and "/api/analyze" in url:
                S.expected_console.append(ev)
                return
            S.console_errors.append(ev)
        except Exception:
            pass

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("request", on_request)
    page.on("response", on_response)
    page.on("requestfailed", on_requestfailed)


def new_context(browser, **kwargs):
    opts: dict[str, Any] = {
        "locale": "pt-BR",
        "viewport": {"width": 1440, "height": 900},
        "permissions": ["clipboard-read", "clipboard-write"],
    }
    if S.storage_state is not None and "storage_state" not in kwargs:
        opts["storage_state"] = S.storage_state
    opts.update(kwargs)
    ctx = browser.new_context(**opts)
    ctx.add_init_script(INIT_SCRIPT)
    return ctx


def new_page(ctx, label: str):
    page = ctx.new_page()
    attach_page(page, label)
    return page


def goto_base(page) -> None:
    page.goto(S.base_url.rstrip("/") + "/", wait_until="domcontentloaded", timeout=30000)


def wait_ready(page, timeout_ms: int = 20000) -> bool:
    start = time.time()
    legacy_since: float | None = None
    while (time.time() - start) * 1000 < timeout_ms:
        try:
            st = page.evaluate(READY_JS)
        except PWError:
            page.wait_for_timeout(120)
            continue
        if st.get("ready"):
            return True
        if st.get("legacy"):
            if legacy_since is None:
                legacy_since = time.time()
            elif time.time() - legacy_since > 1.2:
                S.notes.append(f"landing não montou: página legada/loader Nexora detectado ({st.get('title')!r})")
                return False
        page.wait_for_timeout(150)
    return False


def page_text(page, root_sel: str | None = None) -> str:
    try:
        if root_sel:
            loc = page.locator(root_sel).first
            if loc.count() == 0:
                return ""
            return loc.inner_text(timeout=3000) or ""
        return page.evaluate("() => (document.body && document.body.innerText) || ''") or ""
    except Exception:
        return ""


def has_text(page, pattern: str, root_sel: str | None = None) -> bool:
    return rx(pattern, page_text(page, root_sel))


def _extract_clickable_kinds(kinds: list[str] | None) -> list[str] | None:
    return kinds


def tag_clickable(page, pattern: str, root_sel: str | None = None, kinds: list[str] | None = None, prefer: str | None = None) -> dict[str, Any]:
    S.click_seq += 1
    nonce = f"mrq{S.click_seq}"
    res = page.evaluate(TAG_CLICKABLE_JS, {
        "pattern": fold(pattern),
        "nonce": nonce,
        "kinds": kinds,
        "rootSel": root_sel,
        "prefer": fold(prefer) if prefer else None,
    })
    res = res or {"found": False}
    res["nonce"] = nonce
    return res


def click_text(page, pattern: str, *, root_sel: str | None = None, kinds: list[str] | None = None,
               prefer: str | None = None, timeout: int = 5000, required: bool = True,
               scroll: bool = True) -> dict[str, Any] | None:
    info = tag_clickable(page, pattern, root_sel=root_sel, kinds=kinds, prefer=prefer)
    if not info.get("found"):
        if required:
            avail = info.get("available") or []
            raise CheckFail(f"elemento clicável não encontrado: /{pattern}/ (disponíveis: {avail[:10]})")
        return None
    loc = page.locator(f"[data-qa-click='{info['nonce']}']").first
    try:
        if scroll:
            loc.evaluate("(el) => el.scrollIntoView({block: 'center', inline: 'nearest'})")
            page.wait_for_timeout(90)
        loc.click(timeout=timeout)
    except PWTimeout as exc:
        raise CheckFail(f"não foi possível clicar em '{info.get('name')}' (/ {pattern}/): {str(exc).splitlines()[0]}")
    except PWError as exc:
        raise CheckFail(f"erro ao clicar em '{info.get('name')}' (/ {pattern}/): {str(exc).splitlines()[0]}")
    return info


def shot(page, name: str, *, full_page: bool = False, selector: str | None = None, timeout: int = 20000) -> str | None:
    path = SHOTS_DIR / name
    try:
        SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        if selector:
            loc = page.locator(selector).first
            if loc.count() == 0:
                raise RuntimeError(f"selector ausente: {selector}")
            loc.screenshot(path=str(path), timeout=timeout)
        else:
            page.screenshot(path=str(path), full_page=full_page, timeout=timeout)
        rel = str(path.relative_to(ROOT)).replace("\\", "/")
        if rel not in S.screenshots:
            S.screenshots.append(rel)
        return str(path)
    except Exception as exc:
        S.notes.append(f"falha ao capturar print {name}: {str(exc).splitlines()[0] if str(exc) else exc}")
        return None


def analyze_image(path: str | Path) -> dict[str, Any]:
    if Image is None:
        return {"available": False}
    try:
        with Image.open(path) as raw:
            im = raw.convert("RGB")
            w, h = im.size
            small = im.copy()
            small.thumbnail((420, 420))
            pixels = list(small.get_flattened_data() if hasattr(small, "get_flattened_data") else small.getdata())
    except Exception as exc:
        return {"available": False, "error": str(exc)}
    if not pixels:
        return {"available": False, "error": "imagem vazia"}
    n = len(pixels)
    lums = [0.2126 * r + 0.7152 * g + 0.0722 * b for (r, g, b) in pixels]
    mean = sum(lums) / n
    std = (sum((x - mean) ** 2 for x in lums) / n) ** 0.5
    dark = sum(1 for x in lums if x < 60) / n
    buckets: dict[int, int] = {}
    for (r, g, b) in pixels:
        key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
        buckets[key] = buckets.get(key, 0) + 1
    max_bucket = max(buckets.values()) / n
    return {
        "available": True,
        "width": w,
        "height": h,
        "mean_lum": round(mean, 2),
        "std_lum": round(std, 2),
        "unique_colors": len(buckets),
        "non_bg_frac": round(1 - max_bucket, 4),
        "dark_frac": round(dark, 4),
        "top_color_frac": round(max_bucket, 4),
        "sampled": n,
    }


def analyze_shot(path: str | Path | None) -> dict[str, Any]:
    if not path:
        return {"available": False, "error": "sem arquivo"}
    return analyze_image(path)


def graph_pixels_ok(stats: dict[str, Any], light: bool = True) -> tuple[bool, str]:
    if not stats.get("available"):
        return False, f"imagem indisponível: {stats.get('error')}"
    nonempty = stats["std_lum"] >= 2.0 and stats["unique_colors"] >= 8 and stats["non_bg_frac"] >= 0.008
    msg = f"pixels: desvio={stats['std_lum']}, cores={stats['unique_colors']}, não-fundo={stats['non_bg_frac']}, média={stats['mean_lum']}, escuros={stats['dark_frac']}"
    if not nonempty:
        return False, "imagem praticamente vazia (" + msg + ")"
    if light and (stats["mean_lum"] < 135 or stats["dark_frac"] > 0.42):
        return False, "tema não parece claro (" + msg + ")"
    return True, msg


def image_diff(path_a: str | Path | None, path_b: str | Path | None) -> dict[str, float]:
    if Image is None or not path_a or not path_b:
        return {"mean_diff": 0.0, "changed_frac": 0.0}
    try:
        with Image.open(path_a) as ia, Image.open(path_b) as ib:
            a = ia.convert("RGB")
            b = ib.convert("RGB")
            if a.size != b.size:
                return {"mean_diff": 255.0, "changed_frac": 1.0}
            diff = ImageChops.difference(a, b).convert("L")
            stat = ImageStat.Stat(diff)
            hist = diff.histogram()
            total = sum(hist) or 1
            changed = sum(hist[13:])
            return {"mean_diff": round(float(stat.mean[0]), 3), "changed_frac": round(changed / total, 5)}
    except Exception as exc:
        S.notes.append(f"image_diff falhou: {exc}")
        return {"mean_diff": 0.0, "changed_frac": 0.0}


def scroll_page(page, target: Any) -> dict[str, Any]:
    try:
        info = page.evaluate(r"""
        (target) => {
          const val = (v) => v === 'bottom' ? 1e9 : (v === 'top' ? 0 : Number(v) || 0);
          const doc = document.scrollingElement || document.documentElement;
          const maxDoc = Math.max(doc.scrollHeight, document.body ? document.body.scrollHeight : 0) - window.innerHeight;
          if (maxDoc > 40) {
            window.scrollTo(0, Math.min(val(target), maxDoc));
            return {mode: 'window', top: Math.round(window.scrollY), max: Math.round(maxDoc)};
          }
          const cands = Array.from(document.querySelectorAll('main, [role=main], #app, #app > *, [data-scroll], .screen, .page, .app, .workspace')).filter((el) => {
            const cs = getComputedStyle(el);
            return /(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 80 && el.clientHeight > 250;
          }).sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
          if (cands.length) {
            const el = cands[0];
            const max = el.scrollHeight - el.clientHeight;
            el.scrollTop = Math.min(val(target), max);
            return {mode: 'inner', top: Math.round(el.scrollTop), max: Math.round(max), el: el.tagName + '.' + String(el.className || '').slice(0, 40)};
          }
          window.scrollTo(0, Math.min(val(target), Math.max(0, maxDoc)));
          return {mode: 'window-static', top: Math.round(window.scrollY), max: Math.round(Math.max(0, maxDoc))};
        }
        """, target)
        page.wait_for_timeout(320)
        return info or {}
    except Exception as exc:
        return {"error": str(exc)}


def tag_graph(page, attr: str = "data-qa-graph", min_area: int = 8000) -> dict[str, Any]:
    try:
        return page.evaluate(TAG_GRAPH_JS, {"attr": attr, "minArea": min_area}) or {"found": False}
    except Exception as exc:
        return {"found": False, "error": str(exc)}


def overflow_audit(page) -> dict[str, Any]:
    try:
        return page.evaluate(OVERFLOW_JS) or {}
    except Exception as exc:
        return {"error": str(exc), "docOverflow": 0, "bodyOverflow": 0, "offenders": []}


def overflow_problems(info: dict[str, Any], tolerance: int = 1) -> list[str]:
    problems: list[str] = []
    if info.get("error"):
        return [f"auditoria falhou: {info['error']}"]
    if abs(info.get("docOverflow", 0)) > tolerance:
        problems.append(f"documentElement.scrollWidth excede viewport em {info.get('docOverflow')}px (scrollWidth={info.get('docScrollWidth')}, innerWidth={info.get('innerWidth')})")
    if abs(info.get("bodyOverflow", 0)) > tolerance:
        problems.append(f"body.scrollWidth excede viewport em {info.get('bodyOverflow')}px")
    offs = info.get("offenders") or []
    if offs:
        sample = "; ".join(f"<{o['tag']} .{o['cls']}> {o['left']}..{o['right']} '{o['text']}'" for o in offs[:4])
        problems.append(f"{len(offs)} elemento(s) visível(is) fora da viewport: {sample}")
    return problems


# ---------------------------------------------------------------------------
# Controles de formulário
# ---------------------------------------------------------------------------
LIST_CONTROLS_JS = r"""
({rootSel}) => {
  const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const root = rootSel ? document.querySelector(rootSel) : document;
  if (!root) return [];
  document.querySelectorAll("[data-qa-ctl]").forEach((e) => e.removeAttribute("data-qa-ctl"));
  const vis = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 1 && r.height > 1;
  };
  const els = Array.from(root.querySelectorAll("input:not([type='hidden']), select, textarea")).filter(vis);
  return els.map((el, i) => {
    el.setAttribute("data-qa-ctl", String(i));
    let label = "";
    if (el.labels && el.labels.length) label = Array.from(el.labels).map((l) => l.innerText || l.textContent || "").join(" ");
    if (!label && el.id) {
      const l = document.querySelector("label[for='" + CSS.escape(el.id) + "']");
      if (l) label = l.innerText || "";
    }
    const labelledby = el.getAttribute("aria-labelledby");
    if (!label && labelledby) label = labelledby.split(/\s+/).map((id) => (document.getElementById(id) || {}).innerText || "").join(" ");
    return {
      idx: i, tag: el.tagName.toLowerCase(), type: (el.getAttribute("type") || "").toLowerCase(),
      name: el.getAttribute("name") || "", id: el.id || "", testid: el.getAttribute("data-testid") || "",
      placeholder: el.getAttribute("placeholder") || "", ariaLabel: el.getAttribute("aria-label") || "",
      label: label.replace(/\s+/g, " ").trim(), value: String(el.value || "").slice(0, 80),
      inputmode: el.getAttribute("inputmode") || "", min: el.getAttribute("min"), max: el.getAttribute("max"),
      maxlength: el.getAttribute("maxlength"), required: el.hasAttribute("required"), disabled: el.disabled === true,
      meta: fold([el.getAttribute("name"), el.id, el.getAttribute("data-testid"), el.getAttribute("placeholder"), el.getAttribute("aria-label"), label, el.getAttribute("autocomplete")].join(" "))
    };
  });
}
"""


def list_controls(page, root_sel: str | None = None) -> list[dict[str, Any]]:
    try:
        return page.evaluate(LIST_CONTROLS_JS, {"rootSel": root_sel}) or []
    except Exception:
        return []


def audit_controls(page, label: str, root_sel: str | None = None) -> list[dict[str, Any]]:
    controls = list_controls(page, root_sel)
    errors: list[str] = []
    for c in controls:
        S.controls_seen.append({**{k: c.get(k) for k in ("tag", "type", "name", "id", "label", "placeholder", "ariaLabel")}, "context": label})
        proper = bool((c.get("label") or "").strip() or (c.get("ariaLabel") or "").strip())
        if not proper:
            item = {"context": label, "tag": c.get("tag"), "type": c.get("type"), "name": c.get("name"), "id": c.get("id"), "placeholder": c.get("placeholder")}
            S.unlabeled_controls.append(item)
            errors.append(f"{c.get('tag')}[name={c.get('name') or c.get('id') or c.get('type')}] sem label/aria-label")
    return errors


def find_control(page, include_rx: str, *, exclude_rx: str | None = None, root_sel: str | None = None,
                 tags: tuple[str, ...] | None = None, types_exclude: tuple[str, ...] = ("checkbox", "radio", "submit", "button", "file", "range", "hidden", "reset")):
    controls = list_controls(page, root_sel)
    for c in controls:
        if tags and c["tag"] not in tags:
            continue
        if c["tag"] == "input" and c["type"] in types_exclude:
            continue
        meta = c["meta"]
        if exclude_rx and rx(exclude_rx, meta):
            continue
        if rx(include_rx, meta):
            return page.locator(f"[data-qa-ctl='{c['idx']}']").first, c
    return None, None


def parse_display_number(text: Any) -> float | None:
    t = fold(text).replace("r$", "").replace(" ", "").strip()
    if not t:
        return None
    if "," in t:
        # pt-BR: vírgula é sempre separador decimal; pontos são milhares.
        t2 = re.sub(r"[^\d,.\-]", "", t).replace(".", "").replace(",", ".")
    else:
        t2 = re.sub(r"[^\d.\-]", "", t)
        if t2.count(".") >= 1:
            parts = t2.lstrip("-").split(".")
            if len(parts) > 2 or (len(parts) == 2 and len(parts[1]) == 3 and 0 < len(parts[0]) <= 3):
                t2 = t2.replace(".", "")
    try:
        return float(t2)
    except Exception:
        return None


def _clear_type(page, loc, text: str) -> None:
    loc.click()
    page.keyboard.press("Control+A")
    page.keyboard.press("Backspace")
    if text:
        page.keyboard.type(text, delay=4)
    page.wait_for_timeout(140)


def set_text(page, loc, value: str, field: str = "campo") -> str:
    try:
        loc.fill(value, timeout=4000)
    except Exception:
        _clear_type(page, loc, value)
    page.wait_for_timeout(90)
    got = loc.input_value()
    if fold(value).strip() not in fold(got).strip() and fold(got).strip() not in fold(value).strip():
        raise CheckFail(f"{field}: valor digitado não ficou no campo (esperado {value!r}, lido {got!r})")
    return got


def set_money(page, loc, amount: float, meta: dict[str, Any], field: str = "valor") -> dict[str, Any]:
    target = round(float(amount), 2)
    if (meta.get("type") or "") == "number":
        loc.fill(str(int(target)) if target == int(target) else f"{target:.2f}")
        page.wait_for_timeout(120)
        got = loc.input_value()
        parsed = parse_display_number(got)
        if parsed is None or abs(parsed - target) > 0.01:
            raise CheckFail(f"{field}: type=number esperado {target}, lido {got!r}")
        return {"typed": str(target), "value": got, "parsed": parsed}
    cents = str(int(round(target * 100)))
    fmt = f"{target:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    candidates = [cents, str(int(target)) if target == int(target) else f"{target:.2f}", fmt, f"{target:.2f}"]
    seen: list[str] = []
    for cand in candidates:
        _clear_type(page, loc, cand)
        got = loc.input_value()
        parsed = parse_display_number(got)
        seen.append(f"type {cand!r}->{got!r}({parsed})")
        if parsed is not None and abs(parsed - target) <= 0.011:
            return {"typed": cand, "value": got, "parsed": parsed}
        # Máscaras em apps reativos podem perder dígitos no keyboard.type; tenta preencher de uma vez.
        try:
            loc.fill(cand)
            page.wait_for_timeout(160)
            got2 = loc.input_value()
            parsed2 = parse_display_number(got2)
            seen.append(f"fill {cand!r}->{got2!r}({parsed2})")
            if parsed2 is not None and abs(parsed2 - target) <= 0.011:
                return {"typed": f"fill:{cand}", "value": got2, "parsed": parsed2}
        except Exception:
            pass
    raise CheckFail(f"{field}: não foi possível fazer o campo valer {target} (tentativas: {'; '.join(seen)})")


def set_integer(page, loc, value: int, meta: dict[str, Any], field: str = "número") -> dict[str, Any]:
    if (meta.get("type") or "") == "number":
        loc.fill(str(int(value)))
        page.wait_for_timeout(100)
        got = loc.input_value()
    else:
        _clear_type(page, loc, str(int(value)))
        got = loc.input_value()
    parsed = parse_display_number(got)
    digits = re.sub(r"\D", "", got)
    ok = (parsed is not None and abs(parsed - value) < 0.01) or (digits.isdigit() and int(digits) == value)
    if not ok:
        raise CheckFail(f"{field}: esperado {value}, campo ficou {got!r}")
    return {"typed": str(value), "value": got, "parsed": parsed}


def tag_modal(page, attr: str = "data-qa-modal-pro", require_email: bool = True, hint: str = "") -> dict[str, Any]:
    try:
        return page.evaluate(r"""
        ({attr, requireEmail, hint}) => {
          document.querySelectorAll("[" + attr + "]").forEach((e) => e.removeAttribute(attr));
          const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
          const vis = (el) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 40 && r.height > 40;
          };
          const hrx = hint ? new RegExp(hint, "i") : null;
          const primary = [];
          for (const el of document.querySelectorAll("[role='dialog'], dialog[open], [aria-modal='true'], .modal")) {
            if (!vis(el)) continue;
            if (el.classList.contains("modal-backdrop") || el.classList.contains("modal-content")) continue;
            const r = el.getBoundingClientRect();
            const area = r.width * r.height;
            if (area < 4000) continue;
            const text = el.innerText || "";
            const hasEmail = !!el.querySelector("input[type='email'], input[name='email'], #pro-email");
            if (requireEmail && !hasEmail) continue;
            if (hrx && !hrx.test(fold(text))) continue;
            primary.push({ el, area, text, hasEmail });
          }
          primary.sort((a, b) => a.area - b.area);
          let pick = primary[0] || null;
          if (!pick) {
            const all = [];
            const sels = ["[class*='drawer']", "[class*='dialog']", "aside", "[class*='sheet']", "[class*='modal-']"];
            for (const el of document.querySelectorAll(sels.join(","))) {
              if (!vis(el)) continue;
              if (el.classList.contains("modal-backdrop") || el.matches("[class*='modal-head'], [class*='modal-title'], [class*='modal-lead'], [class*='modal-list'], .modal-content")) continue;
              const r = el.getBoundingClientRect();
              const area = r.width * r.height;
              if (area < 4000) continue;
              const text = el.innerText || "";
              const hasEmail = !!el.querySelector("input[type='email'], input[name='email'], #pro-email");
              if (requireEmail && !hasEmail) continue;
              if (hrx && !hrx.test(fold(text))) continue;
              all.push({ el, area, text, hasEmail });
            }
            all.sort((a, b) => a.area - b.area);
            pick = all[0] || null;
          }
          if (!pick) return { found: false, dialogs: document.querySelectorAll("[role='dialog']").length };
          pick.el.setAttribute(attr, "1");
          const r = pick.el.getBoundingClientRect();
          return { found: true, area: Math.round(pick.area), text: pick.text.slice(0, 1500), hasEmail: pick.hasEmail, rect: {left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom)}, w: Math.round(r.width), h: Math.round(r.height) };
        }
        """, {"attr": attr, "requireEmail": require_email, "hint": fold(hint) if hint else ""}) or {"found": False}
    except Exception as exc:
        return {"found": False, "error": str(exc)}


def tag_panel(page, route: dict[str, Any] | None) -> dict[str, Any]:
    title = (route or {}).get("title", "")
    quality = {"best": "melhor", "balanced": "equilibrado", "risky": "arriscado", "worst": "pior"}.get((route or {}).get("id", ""), (route or {}).get("quality", ""))
    outcome = (route or {}).get("outcome", "")
    summary = (route or {}).get("summary", "")
    try:
        return page.evaluate(r"""
        ({title, quality, outcome, summary}) => {
          const attr = "data-qa-panel";
          document.querySelectorAll("[" + attr + "]").forEach((e) => e.removeAttribute(attr));
          const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
          const vis = (el) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 40 && r.height > 40;
          };
          const fTitle = fold(title), fQual = fold(quality), fOut = fold(outcome), fSum = fold(summary).slice(0, 42);
          const vw = window.innerWidth, vh = window.innerHeight;
          const cands = [];
          for (const el of document.querySelectorAll("aside, [role='dialog'], [role='complementary'], [class*='panel'], [class*='drawer'], [class*='sheet'], [class*='detail'], [class*='inspector'], section, article, div")) {
            if (!vis(el)) continue;
            if (el === document.body || el.tagName === "MAIN") continue;
            const t = fold(el.innerText || "");
            if (t.length < 80) continue;
            let ok = true;
            if (fOut) ok = ok && t.includes(fOut);
            if (fTitle) ok = ok && (t.includes(fTitle) || t.includes(fQual));
            else if (fQual) ok = ok && t.includes(fQual);
            if (fSum) ok = ok && t.includes(fSum);
            if (!fOut && !fSum) {
              const keys = ["resumo", "resultado", "etapa", "risco", "acao", "acoes", "pontuacao"].filter((k) => t.includes(k));
              ok = ok && keys.length >= 2;
            }
            if (!ok) continue;
            const r = el.getBoundingClientRect();
            const area = r.width * r.height;
            if (area < 5000) continue;
            if (area > vw * vh * 0.96) continue;
            cands.push({ el, area, text: el.innerText || "", r });
          }
          cands.sort((a, b) => a.area - b.area);
          let pick = cands[0];
          if (!pick) return { found: false };
          const host = pick.el.closest("aside, [role='dialog'], [role='complementary']");
          if (host && host !== pick.el && vis(host)) {
            const ht = fold(host.innerText || "");
            if ((!fTitle || ht.includes(fTitle) || ht.includes(fQual)) && (!fOut || ht.includes(fOut))) {
              const hr = host.getBoundingClientRect();
              pick = { el: host, area: Math.round(hr.width * hr.height), text: host.innerText || "" };
            }
          }
          pick.el.setAttribute(attr, "1");
          const r = pick.el.getBoundingClientRect();
          return { found: true, area: Math.round(pick.area), text: pick.text.slice(0, 2500), rect: {left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom)}, w: Math.round(r.width), h: Math.round(r.height) };
        }
        """, {"title": title, "quality": quality, "outcome": outcome, "summary": summary}) or {"found": False}
    except Exception as exc:
        return {"found": False, "error": str(exc)}


def tag_header(page) -> dict[str, Any]:
    try:
        return page.evaluate(r"""
        () => {
          const attr = "data-qa-header";
          document.querySelectorAll("[" + attr + "]").forEach((e) => e.removeAttribute(attr));
          const vis = (el) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 100 && r.height > 20;
          };
          let pick = Array.from(document.querySelectorAll("header, [role='banner']")).find(vis) || null;
          if (!pick) {
            const cands = Array.from(document.querySelectorAll("body *")).filter((el) => {
              if (!vis(el)) return false;
              const cs = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              const t = el.innerText || "";
              return r.top < 80 && r.height < 220 && (/meus mapas|objetivo|novo teste/i.test(t) || /money radar/i.test(t)) && (cs.position === "fixed" || cs.position === "sticky" || el.closest("[class*='header'], [class*='topbar'], [class*='bar']") || el.querySelector("a,button,[role='button']"));
            }).sort((a, b) => (a.getBoundingClientRect().width * a.getBoundingClientRect().height) - (b.getBoundingClientRect().width * b.getBoundingClientRect().height));
            pick = cands[0] || null;
          }
          if (!pick) return { found: false };
          pick.setAttribute(attr, "1");
          const r = pick.getBoundingClientRect();
          const cs = getComputedStyle(pick);
          return { found: true, position: cs.position, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height), text: (pick.innerText || "").replace(/\s+/g, " ").slice(0, 500) };
        }
        """) or {"found": False}
    except Exception as exc:
        return {"found": False, "error": str(exc)}


def tag_plan(page) -> dict[str, Any]:
    try:
        return page.evaluate(r"""
        () => {
          const attr = "data-qa-plan";
          document.querySelectorAll("[" + attr + "]").forEach((e) => e.removeAttribute(attr));
          document.querySelectorAll("[data-qa-plan-check]").forEach((e) => e.removeAttribute("data-qa-plan-check"));
          const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
          const vis = (el) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return cs.display !== "none" && cs.visibility !== "hidden" && r.width > 1 && r.height > 1;
          };
          const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,legend,strong,p,span,div")).filter((el) => vis(el) && /plano de 30 dias|seu plano de 30 dias|plano de acao de 30 dias/.test(fold(el.innerText || "")));
          const sections = [];
          for (const h of headings) {
            let p = h;
            for (let depth = 0; depth < 7 && p && p !== document.body; depth++) {
              p = p.parentElement;
              if (!p || p === document.body) break;
              const boxes = Array.from(p.querySelectorAll("input[type='checkbox'], [role='checkbox']"));
              if (boxes.length >= 2) { sections.push({ el: p, boxes, area: p.getBoundingClientRect().width * p.getBoundingClientRect().height }); break; }
            }
          }
          sections.sort((a, b) => a.area - b.area);
          const pick = sections[0];
          if (!pick) return { found: false };
          pick.el.setAttribute(attr, "1");
          const boxes = [];
          const raw = Array.from(pick.el.querySelectorAll("input[type='checkbox'], [role='checkbox']"));
          raw.forEach((el, i) => {
            el.setAttribute("data-qa-plan-check", String(i));
            const row = el.closest("li, label, [class*='task'], [class*='plan-item'], [data-plan-index], [data-task]") || el.parentElement;
            const rowText = ((row && row.innerText) || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 160);
            const rr = row ? row.getBoundingClientRect() : el.getBoundingClientRect();
            boxes.push({ i, tag: el.tagName.toLowerCase(), type: el.getAttribute("type") || "", role: el.getAttribute("role") || "", checked: el.checked === true || el.getAttribute("aria-checked") === "true", label: rowText, visible: vis(el), rowVisible: rr.width > 1 && rr.height > 1, disabled: el.disabled === true });
          });
          return { found: true, count: boxes.length, boxes, area: Math.round(pick.area), text: (pick.el.innerText || "").slice(0, 1800) };
        }
        """) or {"found": False}
    except Exception as exc:
        return {"found": False, "error": str(exc)}


def read_plan(page) -> dict[str, Any]:
    try:
        return tag_plan(page)
    except Exception:
        return {"found": False}


def toggle_plan_check(page, index: int) -> bool:
    loc = page.locator(f"[data-qa-plan-check='{index}']").first
    if loc.count() == 0:
        return False
    try:
        loc.scroll_into_view_if_needed(timeout=2000)
    except Exception:
        pass
    try:
        loc.click(force=True, timeout=2500)
    except Exception:
        try:
            loc.evaluate("(el) => el.click()")
        except Exception:
            return False
    page.wait_for_timeout(180)
    return True


# ---------------------------------------------------------------------------
# Auditorias de acessibilidade / identidade
# ---------------------------------------------------------------------------
AUDIT_INTERACTIVE_JS = r"""
({label}) => {
  const vis = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 1 && r.height > 1;
  };
  const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const sels = "button, a[href], [role='button'], [role='link'], [role='tab'], [role='menuitem'], input[type='submit'], input[type='button'], summary";
  const unnamed = [];
  for (const el of document.querySelectorAll(sels)) {
    if (!vis(el)) continue;
    if (el.closest("[aria-hidden='true']")) continue;
    const imgAlt = Array.from(el.querySelectorAll("img[alt]")).map((i) => i.alt).join(" ");
    const svgTitle = Array.from(el.querySelectorAll("svg title")).map((t) => t.textContent || "").join(" ");
    const name = fold([el.innerText || "", el.getAttribute("aria-label") || "", el.getAttribute("title") || "", el.tagName === "INPUT" ? el.value || "" : "", imgAlt, svgTitle].join(" "));
    if (!name || name.length < 1) {
      unnamed.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || "").slice(0, 50), id: el.id || "" });
    }
  }
  const imgs = [];
  for (const img of document.querySelectorAll("img")) {
    if (!vis(img)) continue;
    if (!img.hasAttribute("alt")) imgs.push((img.getAttribute("src") || "").slice(0, 80));
  }
  for (const svg of document.querySelectorAll("svg[role='img']")) {
    if (!vis(svg)) continue;
    if (!svg.getAttribute("aria-label") && !svg.querySelector("title")) imgs.push("svg[role=img] sem nome");
  }
  const h1s = Array.from(document.querySelectorAll("h1")).filter(vis).map((h) => (h.innerText || "").replace(/\s+/g, " ").slice(0, 120));
  const cnt = (sel) => Array.from(document.querySelectorAll(sel)).filter(vis).length;
  return {
    unnamed, imgs, h1s,
    landmarks: {header: cnt("header, [role='banner']"), main: cnt("main, [role='main']"), footer: cnt("footer, [role='contentinfo']"), nav: cnt("nav, [role='navigation']")},
    lang: document.documentElement.getAttribute("lang") || ""
  };
}
"""


def audit_interactive(page, label: str) -> dict[str, Any]:
    try:
        res = page.evaluate(AUDIT_INTERACTIVE_JS, {"label": label}) or {}
    except Exception:
        return {}
    for item in res.get("unnamed", []):
        S.unnamed_interactive.append({"context": label, **item})
    for item in res.get("imgs", []):
        rec = f"{label}: {item}"
        if rec not in S.images_without_alt:
            S.images_without_alt.append(rec)
    res["label"] = label
    return res


CONTRAST_JS = r"""
() => {
  const parse = (c) => {
    const m = String(c || "").match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[,\s\/]+/).filter(Boolean).map(Number);
    if (p.length < 3 || p.some((n) => Number.isNaN(n))) return null;
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  };
  const rel = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const l1 = rel(a), l2 = rel(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const vis = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 2 && r.height > 2;
  };
  const seen = new Set();
  const failures = [];
  let checked = 0, skipped = 0, gradient = 0;
  const sels = "h1,h2,h3,h4,h5,h6,p,li,a,button,label,strong,small,span,em,b,blockquote,figcaption,dt,dd,summary,legend,th,td";
  for (const el of document.querySelectorAll(sels)) {
    if (!vis(el)) continue;
    if (el.closest("[aria-hidden='true']")) continue;
    if (seen.has(el)) continue;
    const hasText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent || "").trim().length > 1);
    if (!hasText) continue;
    const own = (el.innerText || "").replace(/\s+/g, " ").trim();
    if (!own || own.length > 220) continue;
    seen.add(el);
    const cs = getComputedStyle(el);
    if (cs.webkitTextFillColor && cs.webkitTextFillColor.includes("rgba(0, 0, 0, 0)")) { skipped++; continue; }
    const fg = parse(cs.color);
    if (!fg || fg.a < 0.5) { skipped++; continue; }
    let bg = null, blocked = false, partial = null, node = el;
    while (node && node.nodeType === 1) {
      const ncs = getComputedStyle(node);
      const bi = ncs.backgroundImage || "none";
      if (bi && bi !== "none" && /gradient|url\(/.test(bi)) { blocked = true; break; }
      const c = parse(ncs.backgroundColor);
      if (c && c.a > 0.95) { bg = c; break; }
      if (c && c.a > 0.05 && !partial) partial = c;
      node = node.parentElement;
    }
    if (blocked) { gradient++; skipped++; continue; }
    if (!bg) {
      if (partial) {
        // Mistura aproximada sobre branco para fundos translúcidos.
        bg = { r: partial.r * partial.a + 255 * (1 - partial.a), g: partial.g * partial.a + 255 * (1 - partial.a), b: partial.b * partial.a + 255 * (1 - partial.a), a: 1 };
      } else { bg = { r: 255, g: 255, b: 255, a: 1 }; }
    }
    const f = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 };
    const size = parseFloat(cs.fontSize) || 16;
    const weightRaw = cs.fontWeight || "400";
    const weight = weightRaw === "bold" ? 700 : (weightRaw === "normal" ? 400 : parseInt(weightRaw, 10) || 400);
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3.0 : 4.5;
    const r = ratio(f, bg);
    checked++;
    if (r + 0.04 < need) {
      failures.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || "").slice(0, 48), text: own.slice(0, 70), ratio: Math.round(r * 100) / 100, need, size: Math.round(size * 10) / 10, weight, fg: `rgb(${Math.round(f.r)},${Math.round(f.g)},${Math.round(f.b)})`, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})` });
    }
  }
  failures.sort((a, b) => a.ratio - b.ratio);
  return { checked, skipped, gradient, failures: failures.slice(0, 24), failureCount: failures.length };
}
"""


def contrast_audit(page) -> dict[str, Any]:
    try:
        return page.evaluate(CONTRAST_JS) or {}
    except Exception as exc:
        return {"error": str(exc), "failures": [], "checked": 0}


ANIM_JS = r"""
() => {
  const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const running = [];
  if (document.getAnimations) {
    for (const a of document.getAnimations()) {
      if (a.playState !== "running") continue;
      let timing = {};
      try { timing = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : {}; } catch (e) {}
      const target = a.effect && a.effect.target;
      running.push({
        name: a.animationName || a.transitionProperty || (a.constructor && a.constructor.name) || "anim",
        duration: typeof timing.duration === "number" ? timing.duration : (a.effect && a.effect.getTiming ? a.effect.getTiming().duration : 0),
        iterations: timing.iterations === Infinity ? "inf" : timing.iterations,
        target: target ? target.tagName.toLowerCase() + "." + String(target.className || "").slice(0, 36) : ""
      });
    }
  }
  const cssLong = [];
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el);
    if (!cs.animationName || cs.animationName === "none") continue;
    const durs = String(cs.animationDuration || "0s").split(",").map((s) => parseFloat(s) || 0);
    const maxDur = Math.max(0, ...durs) * 1000;
    if (maxDur > 100) {
      cssLong.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || "").slice(0, 36), name: cs.animationName, durationMs: Math.round(maxDur), iteration: cs.animationIterationCount });
      if (cssLong.length >= 12) break;
    }
  }
  const h1 = document.querySelector("h1");
  let h1Info = null;
  if (h1) {
    const cs = getComputedStyle(h1);
    const r = h1.getBoundingClientRect();
    h1Info = { text: (h1.innerText || "").slice(0, 80), opacity: cs.opacity, visibility: cs.visibility, display: cs.display, transform: cs.transform, w: Math.round(r.width), h: Math.round(r.height) };
  }
  return { reduce, runningCount: running.length, running: running.filter((a) => Number(a.duration) > 100).slice(0, 15), cssLong, h1: h1Info };
}
"""


def anim_audit(page) -> dict[str, Any]:
    try:
        return page.evaluate(ANIM_JS) or {}
    except Exception as exc:
        return {"error": str(exc), "running": [], "cssLong": []}


TOUCH_JS = r"""
() => {
  const vis = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 1 && r.height > 1;
  };
  const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const out = [];
  const sel = "button, a[href], [role='button'], [role='tab'], [role='link'], input[type='submit'], summary";
  for (const el of document.querySelectorAll(sel)) {
    if (!vis(el)) continue;
    if (el.closest("[aria-hidden='true']")) continue;
    const r = el.getBoundingClientRect();
    const raw = (el.innerText || el.value || "").replace(/\s+/g, " ").trim();
    const name = fold([raw, el.getAttribute("aria-label") || "", el.getAttribute("title") || ""].join(" "));
    const header = !!el.closest("header, [role='banner'], [data-qa-header]");
    const cs0 = getComputedStyle(el);
    out.push({ tag: el.tagName.toLowerCase(), cls: String(el.className || "").slice(0, 60), display: cs0.display, text: raw.slice(0, 50), name: name.slice(0, 120), w: Math.round(r.width), h: Math.round(r.height), header, iconOnly: raw.length <= 2 && !!el.querySelector("svg,img,canvas") });
    if (out.length >= 220) break;
  }
  return out;
}
"""


def touch_audit(page) -> list[dict[str, Any]]:
    try:
        data = page.evaluate(TOUCH_JS) or []
    except Exception:
        return []
    return data


IDENTITY_JS = r"""
async () => {
  try { await document.fonts.ready; } catch (e) {}
  const loaded = [];
  try { for (const f of document.fonts) { loaded.push({ family: f.family, status: f.status, weight: f.weight || "" }); } } catch (e) {}
  const icon = document.querySelector("link[rel~='icon'], link[rel='shortcut icon'], link[rel='apple-touch-icon']");
  const theme = document.querySelector("meta[name='theme-color']");
  const desc = document.querySelector("meta[name='description']");
  const title = document.title || "";
  let scrollRules = 0, samples = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules;
    try { rules = sheet.cssRules; } catch (e) { continue; }
    const walk = (list) => {
      if (!list) return;
      for (const r of Array.from(list)) {
        const txt = r.cssText || "";
        if (/scrollbar/i.test(txt)) { scrollRules++; if (samples.length < 3) samples.push(txt.slice(0, 130)); }
        if (r.cssRules) walk(r.cssRules);
      }
    };
    walk(rules);
  }
  const root = getComputedStyle(document.documentElement);
  const body = getComputedStyle(document.body);
  return {
    title, desc: desc ? desc.getAttribute("content") || "" : "", lang: document.documentElement.getAttribute("lang") || "",
    iconHref: icon ? icon.getAttribute("href") || "" : "", themeColor: theme ? theme.getAttribute("content") || "" : "",
    fonts: loaded, scrollRules, scrollSamples: samples,
    rootScrollbarColor: root.scrollbarColor || "auto", bodyScrollbarColor: body.scrollbarColor || "auto",
    bodyBg: body.backgroundColor, bodyColor: body.color, bodyFont: body.fontFamily
  };
}
"""


def identity_audit(page) -> dict[str, Any]:
    try:
        return page.evaluate(IDENTITY_JS) or {}
    except Exception as exc:
        return {"error": str(exc)}


def hex_lightness(value: str) -> float | None:
    v = (value or "").strip()
    m = re.match(r"#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$", v)
    if not m:
        m2 = re.match(r"rgba?\(([^)]+)\)", v)
        if m2:
            parts = [p.strip() for p in re.split(r"[,\s/]+", m2.group(1)) if p.strip()]
            try:
                return (float(parts[0]) + float(parts[1]) + float(parts[2])) / 3
            except Exception:
                return None
        return None
    h = m.group(1)
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def storage_snapshot(page) -> dict[str, str]:
    try:
        return page.evaluate("() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) o[k] = localStorage.getItem(k); } return o; }") or {}
    except Exception:
        return {}


def find_maps_in_storage(snap: dict[str, str]) -> tuple[str | None, list[dict[str, Any]]]:
    for k, v in snap.items():
        if not v:
            continue
        try:
            parsed = json.loads(v)
        except Exception:
            continue
        if isinstance(parsed, list) and parsed and isinstance(parsed[0], dict) and "report" in parsed[0]:
            return k, parsed
        if isinstance(parsed, dict) and isinstance(parsed.get("report"), dict):
            return k, [parsed]
    return None, []


# ---------------------------------------------------------------------------
# Verificações estáticas (comandos, README, prints)
# ---------------------------------------------------------------------------
def run_npm(script: str, timeout: int = 240) -> tuple[int, str]:
    LOGS_DIR.mkdir(parents=True, exist_ok=True)
    cmd = f"npm {script}"
    env = dict(os.environ)
    env.setdefault("NO_COLOR", "1")
    env["CI"] = "1"
    try:
        proc = subprocess.run(["cmd", "/d", "/s", "/c", cmd], cwd=str(ROOT), capture_output=True, timeout=timeout,
                              encoding="utf-8", errors="replace", env=env)
        out = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
        code = proc.returncode
    except subprocess.TimeoutExpired as exc:
        out = f"TIMEOUT após {timeout}s\n" + (exc.stdout or "") if isinstance(exc.stdout, str) else f"TIMEOUT após {timeout}s"
        code = 124
    try:
        (LOGS_DIR / f"npm-{script.replace(' ', '-')}.log").write_text(out, encoding="utf-8", errors="replace")
    except Exception:
        pass
    return code, out


def brief_output(out: str, lines: int = 14) -> list[str]:
    cleaned = [re.sub(r"\x1b\[[0-9;]*m", "", ln).rstrip() for ln in (out or "").splitlines() if ln.strip()]
    return cleaned[-lines:]


def run_static_checks(skip_static: bool) -> None:
    pkg_path = ROOT / "package.json"
    try:
        pkg = json.loads(pkg_path.read_text(encoding="utf-8"))
    except Exception:
        pkg = {}
    S.static["package_name"] = pkg.get("name", "")
    S.static["package_ok"] = pkg.get("name") == "money-radar-ai"

    if skip_static:
        for cid in ("T-01", "T-02", "T-03", "T-05", "T-06"):
            R.set(cid, False, blocked=True, error="verificação estática ignorada (--skip-static)")
        return

    # T-01 npm test
    code, out = run_npm("test", timeout=180)
    passed_n = re.search(r"pass\s+(\d+)", out)
    fail_n = re.search(r"fail\s+(\d+)", out)
    details = brief_output(out)
    if passed_n:
        details.insert(0, f"pass={passed_n.group(1)}, fail={fail_n.group(1) if fail_n else '?'}")
    R.set("T-01", code == 0, details=details, evidence=["qa-artifacts/logs/npm-test.log"],
          error=f"npm test saiu com código {code}")

    # T-02 typecheck
    code, out = run_npm("run typecheck", timeout=180)
    ts_files = list((ROOT / "src").glob("**/*.ts")) if (ROOT / "src").exists() else []
    det = [f"arquivos .ts em src/: {len(ts_files)}"] + brief_output(out, 10)
    R.set("T-02", code == 0, details=det, evidence=["qa-artifacts/logs/npm-run-typecheck.log"],
          error=f"npm run typecheck saiu com código {code}")

    # T-03 build
    code, out = run_npm("run build", timeout=240)
    dist = ROOT / "dist"
    dist_files = []
    if dist.exists():
        dist_files = [str(p.relative_to(dist)).replace("\\", "/") for p in dist.rglob("*") if p.is_file()]
    has_index = "index.html" in dist_files
    has_assets = any(f.startswith("assets/") for f in dist_files)
    det = [f"exit={code}; dist/index.html={has_index}; assets={has_assets}; arquivos={len(dist_files)}"]
    if code != 0:
        det += brief_output(out, 12)
    R.set("T-03", code == 0 and has_index and has_assets, details=det, evidence=["qa-artifacts/logs/npm-run-build.log"],
          error=f"npm run build falhou (exit {code}, index={has_index}, assets={has_assets})")

    # T-05 README
    readme = ROOT / "README.md"
    problems: list[str] = []
    if not readme.exists():
        problems.append("README.md ausente")
        text = ""
    else:
        text = readme.read_text(encoding="utf-8", errors="replace")
        if len(text) < 1500:
            problems.append(f"README muito curto ({len(text)} caracteres)")
        checks = {
            "marca Money Radar": r"money radar",
            "arquitetura": r"arquitetura|estrutura|stack",
            "como rodar": r"npm run dev|npm install|como rodar|instala[cç][aã]o",
            "build/test": r"npm run build|npm test",
            "variáveis de ambiente": r"gemini_api_key|google_ai_api_key|vari[aá]ve(is)? de ambiente|\.env",
            "privacidade": r"privacidade|lgpd|dados (ficam|s[aã]o)|n[aã]o (guardamos|armazenamos|enviamos)",
            "limites": r"limita[cç][oõ]es|limites|escopo|n[aã]o [eé] recomenda",
            "licença": r"licen[cç]a|license",
        }
        for name, pattern in checks.items():
            if not rx(pattern, text):
                problems.append(f"seção/conteúdo ausente: {name}")
        forbidden = find_rx(r"nexora", text)
        if forbidden:
            problems.append(f"README contém termo proibido: {forbidden[:3]}")
    R.set("T-05", not problems, details=problems or [f"README com {len(text)} caracteres e seções obrigatórias"], error="; ".join(problems))

    # T-06 prints finais
    shots_dir = ROOT / "docs" / "screenshots"
    final_imgs: list[str] = []
    problems = []
    if not shots_dir.exists():
        problems.append("docs/screenshots/ ausente")
    else:
        for p in sorted(shots_dir.iterdir()):
            if p.is_file() and p.suffix.lower() in (".png", ".jpg", ".jpeg", ".webp") and p.stat().st_size > 8000:
                if "nexora" in p.name.lower():
                    problems.append(f"arquivo com nome antigo: {p.name}")
                else:
                    final_imgs.append(p.name)
        if len(final_imgs) < 5:
            problems.append(f"apenas {len(final_imgs)} print(s) válido(s) (mínimo 5): {final_imgs}")
    R.set("T-06", not problems, details=final_imgs[:12] if final_imgs else problems, error="; ".join(problems))

    # T-04 placeholder: será finalizado ao fim do E2E (console).
    # S-01 parte estática fica em S.static; o E2E combina.


# ---------------------------------------------------------------------------
# Wizard, geração e restauração do mapa
# ---------------------------------------------------------------------------
def wait_for_map(page, timeout_ms: int = 45000) -> tuple[str, dict[str, Any], float]:
    start = time.time()
    last: dict[str, Any] = {}
    shot_loading = False
    info_js = r"""
    () => {
      const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      const vis = (el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 1 && r.height > 1;
      };
      const txt = (document.body && document.body.innerText) || "";
      const ftxt = fold(txt);
      if (!window.__qaSeen) window.__qaSeen = { phrases: [], loading: false };
      const seenLoading = window.__qaSeen && window.__qaSeen.loading;
      const canvases = Array.from(document.querySelectorAll("canvas")).filter((c) => {
        if (!vis(c)) return false;
        const r = c.getBoundingClientRect();
        return r.width * r.height >= 8000;
      });
      const graphs = Array.from(document.querySelectorAll("svg")).filter((s) => {
        if (!vis(s)) return false;
        const r = s.getBoundingClientRect();
        return r.width * r.height >= 30000 && s.querySelectorAll("path,circle,line,polyline,ellipse").length >= 25;
      });
      const bigGraph = canvases.length > 0 || graphs.length > 0;
      const clickEls = Array.from(document.querySelectorAll("button, a[href], [role='button']")).filter(vis);
      const clickNames = clickEls.map((el) => fold((el.innerText || "") + " " + (el.getAttribute("aria-label") || ""))).join(" | ");
      const hasMeus = /meus mapas/.test(clickNames);
      const hasNovo = /novo teste|reavaliar/.test(clickNames + " | " + ftxt);
      const objectivePill = /objetivo/.test(ftxt);
      const workspaceText = /seu plano de 30 dias|o que a ia viu|causas provaveis|e se voce gastar assim|dicas|mapa vivo/.test(ftxt);
      const genView = document.querySelector(".gen-view");
      const inGen = !!(genView && vis(genView));
      let overlay = inGen;
      for (const el of document.querySelectorAll("[role='progressbar'], [class*='loading'], [class*='loader'], [class*='gerando'], [class*='generating'], [class*='splash']")) {
        if (!vis(el)) continue;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (r.width >= window.innerWidth * 0.5 && r.height >= window.innerHeight * 0.35 && r.width > 200) {
          const t = fold(el.innerText || "");
          if (el.getAttribute("role") === "progressbar" || /lendo|investigando|cultivando|destacando|gerando/.test(t) || /(fixed|absolute)/.test(cs.position)) { overlay = true; break; }
        }
      }
      const seenLoadingNow = !!(window.__qaSeen && window.__qaSeen.loading) || inGen;
      const genBtn = clickEls.some((el) => /gerar (meu )?mapa|gerar com ia|gerando/.test(fold((el.innerText || "") + " " + (el.getAttribute("aria-label") || ""))));
      const errEl = Array.from(document.querySelectorAll("main, section, [role='alert'], [class*='error'], [class*='erro'], #gen-error")).some((el) => vis(el) && /nao foi possivel|nao conseguimos|algo deu errado|erro ao gerar|erro ao criar|falha ao gerar|ops, algo|o mapa nao cresceu|algo interrompeu/.test(fold(el.innerText || "")));
      const mapReady = bigGraph && hasMeus && hasNovo && !overlay && !inGen;
      return { mapReady, bigGraph, inGen, objectivePill, hasMeus, hasNovo, workspaceText, overlay, seenLoading: seenLoadingNow, genBtn, errEl, title: document.title, txt: txt.slice(0, 240) };
    }
    """
    while (time.time() - start) * 1000 < timeout_ms:
        try:
            info = page.evaluate(info_js) or {}
        except PWError:
            page.wait_for_timeout(150)
            continue
        last = info
        if (info.get("overlay") or info.get("seenLoading")) and not info.get("bigGraph") and not shot_loading:
            shot_loading = True
            shot(page, "03-carregando.png")
        if info.get("mapReady"):
            elapsed = time.time() - start
            page.wait_for_timeout(1300)
            return "ready", info, elapsed
        if info.get("errEl") and not info.get("overlay") and not info.get("bigGraph") and not info.get("genBtn"):
            page.wait_for_timeout(500)
            return "error", info, time.time() - start
        page.wait_for_timeout(220)
    return "timeout", last, time.time() - start


def install_gen_observer(page) -> None:
    try:
        page.evaluate(r"""
        () => {
          const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
          const pats = [
            ["lendo", /lendo (seus|os) (numeros|dados)|lendo seu raio-x|lendo suas informacoes/],
            ["investigando", /investigando|analisando (causas|possibilidades|hipoteses|seus dados)/],
            ["cultivando", /cultivando|criando (seus|os) caminhos|montando (seus|os)? ?caminhos|tecendo/],
            ["destacando", /destacando|comparando (o )?melhor e (o )?pior|revelando/],
          ];
          window.__qaSeen = { phrases: [], loading: false, error: false, overlaySeen: false };
          const scan = () => {
            const raw = (document.body && document.body.innerText) || "";
            const t = fold(raw);
            const gv = document.querySelector(".gen-view");
            if (gv) { const gr = gv.getBoundingClientRect(); if (getComputedStyle(gv).display !== "none" && gr.height > 200) window.__qaSeen.loading = true; }
            for (const [k, r] of pats) { if (r.test(t) && !window.__qaSeen.phrases.includes(k)) window.__qaSeen.phrases.push(k); }
            const rp = document.querySelector("[role='progressbar']");
            if (rp) {
              const r = rp.getBoundingClientRect();
              if (r.width >= innerWidth * 0.5 && r.height >= innerHeight * 0.35) window.__qaSeen.loading = true;
            }
            const overlays = Array.from(document.querySelectorAll("[class*='loading'], [class*='loader'], [class*='gerando'], [class*='generating'], [class*='splash']"));
            for (const el of overlays) {
              const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
              if (cs.display !== "none" && cs.visibility !== "hidden" && r.width >= innerWidth * 0.5 && r.height >= innerHeight * 0.35) window.__qaSeen.loading = true;
            }
            if (/nao foi possivel gerar|nao conseguimos gerar|erro ao gerar|falha ao gerar|algo deu errado/.test(t)) window.__qaSeen.error = true;
          };
          window.__qaSeen.scan = scan;
          scan();
          if (window.__qaObserver) { try { window.__qaObserver.disconnect(); } catch (e) {} }
          window.__qaObserver = new MutationObserver(scan);
          window.__qaObserver.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
        }
        """)
    except Exception as exc:
        S.notes.append(f"observer de geração não instalado: {exc}")


def read_gen_observer(page) -> dict[str, Any]:
    try:
        return page.evaluate("() => window.__qaSeen || {}") or {}
    except Exception:
        return {}


def _control_summary(page: list[dict[str, Any]] | None = None) -> str:
    controls = page if isinstance(page, list) else []
    return "; ".join(f"{c['tag']}[{c['type'] or 'select'}] name={c['name'] or c['id'] or '?'} label='{(c['label'] or c['placeholder'] or c['ariaLabel'] or '')[:32]}'" for c in controls[:10])


def choose_control(page, field: str, include_rx: str, *, exclude_rx: str | None = None,
                   fallback: Callable[[list[dict[str, Any]]], dict[str, Any] | None] | None = None,
                   root_sel: str | None = None, tags: tuple[str, ...] | None = None):
    loc, meta = find_control(page, include_rx, exclude_rx=exclude_rx, root_sel=root_sel, tags=tags)
    if loc is not None and meta is not None:
        return loc, meta
    controls = list_controls(page, root_sel)
    if fallback is not None:
        cand = fallback(controls)
        if cand is not None:
            return page.locator(f"[data-qa-ctl='{cand['idx']}']").first, cand
    raise CheckFail(f"{field}: campo não encontrado entre os controles visíveis ({_control_summary(controls)})")


def _usable(c: dict[str, Any]) -> bool:
    if c["tag"] == "input" and c["type"] in ("checkbox", "radio", "submit", "button", "hidden", "file", "range", "reset"):
        return False
    return True


def _advance_wizard(page, label: str) -> None:
    res = click_text(page, r"continuar|proximo|avancar|seguir|prosseguir", prefer=r"continuar|proximo|avancar|seguir", required=False)
    if res is None:
        res = click_text(page, r"revisar|ver resumo|ver meu diagnostico|ir para (a )?revisao|finalizar|proximo passo|ir para o proximo", required=False)
    if res is None:
        raise CheckFail(f"{label}: botão de avançar não encontrado")
    page.wait_for_timeout(520)


def open_wizard_by_click(page) -> None:
    click_text(page, r"criar meu mapa|comecar meu mapa|montar meu mapa|fazer meu mapa|descobrir meu caminho", prefer=r"criar meu mapa gratis|criar meu mapa")
    page.wait_for_timeout(550)


def manual_fill_wizard(page, *, custom_title: str | None = None, custom_notes: str | None = None) -> dict[str, Any]:
    """Preenche os 6 passos manualmente. Retorna evidências; lança CheckFail com o motivo exato."""
    vals = {
        "goalTitle": custom_title or "Quitar R$ 8.000 do cartão",
        "goalAmount": 8000, "goalMonths": 12,
        "income": 4200, "reserve": 600,
        "fixedCosts": 2100, "variableSpending": 1450,
        "debtPayments": 480,
        "scenarioTitle": "Parcelar um celular novo de R$ 3.600 em 10x",
        "scenarioAmount": 3600, "scenarioMode": "parcelado", "scenarioInstallments": 10,
        "notes": custom_notes or "Meu salário cai todo dia 5 e eu costumo usar o limite do cartão quando aperta no fim do mês.",
    }
    ev: dict[str, Any] = {"steps": [], "values": {}}
    audit_controls(page, "wizard-passo-1")
    audit_interactive(page, "wizard-passo-1")
    shot(page, "02-wizard-passo1.png")

    # Passo 1 — objetivo
    loc, meta = choose_control(page, "objetivo (título)", r"goaltitle|goal_title|goal-title|goalname|goal_name|objetivo|titulo|sonho|title|meta\b",
                               exclude_rx=r"amount|valor|months|month|prazo|meses|deadline|busca|search",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] in ("input", "textarea") and c["type"] in ("", "text", "search") and not rx(r"valor|amount|months|prazo|mes", c["meta"])), None))
    ev["values"]["goalTitle"] = set_text(page, loc, vals["goalTitle"], "título do objetivo")

    loc, meta = choose_control(page, "valor-alvo", r"goal.?amount|goalamount|valor.?alvo|valor.?objetivo|valor.?da.?meta|amount|valor|quanto custa|meta financeira",
                               exclude_rx=r"month|prazo|meses|installment|parcela",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and rx(r"valor|amount|r\$", c["meta"] + " " + c["placeholder"])), None))
    ev["values"]["goalAmount"] = set_money(page, loc, vals["goalAmount"], meta, "valor-alvo")["value"]

    loc, meta = choose_control(page, "prazo em meses", r"goal.?months|goalmonths|prazo|months|meses|deadline|em quantos meses",
                               exclude_rx=r"amount|valor",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and (c["type"] == "number" or rx(r"mes|month|prazo", c["meta"]))), None))
    ev["values"]["goalMonths"] = set_integer(page, loc, vals["goalMonths"], meta, "prazo em meses")["value"]
    ev["steps"].append(1)
    _advance_wizard(page, "passo 1 -> 2")

    # Voltar deve preservar o que foi digitado
    back = click_text(page, r"voltar|passo anterior|anterior|retornar", prefer=r"^voltar$|voltar", required=False)
    if back is not None:
        page.wait_for_timeout(500)
        tloc, _ = find_control(page, r"goaltitle|goal_title|goal-title|goalname|goal_name|objetivo|titulo|title|meta\b", exclude_rx=r"amount|valor|months|month|prazo|meses|deadline")
        got_title = tloc.input_value() if tloc is not None else ""
        ev["voltar_ok"] = bool(got_title and fold(vals["goalTitle"]).split()[0] in fold(got_title))
        ev["voltar_title"] = got_title[:80]
        _advance_wizard(page, "passo 1 -> 2 (retomada)")
    else:
        ev["voltar_ok"] = False

    # Passo 2 — renda e reserva
    audit_controls(page, "wizard-passo-2")
    loc, meta = choose_control(page, "renda líquida mensal", r"income|renda|salario|recebe|ganha|renda mensal",
                               exclude_rx=r"reserve|reserva|guardad|poupanc|extra",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and rx(r"renda|income|salario", c["meta"])), None))
    ev["values"]["income"] = set_money(page, loc, vals["income"], meta, "renda mensal")["value"]
    loc, meta = choose_control(page, "reserva atual", r"reserve|reserva|guardad|poupanc|patrimonio|emergencia",
                               exclude_rx=r"income|renda",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and rx(r"reserv|guardad|poup", c["meta"])), None))
    ev["values"]["reserve"] = set_money(page, loc, vals["reserve"], meta, "reserva")["value"]
    ev["steps"].append(2)
    _advance_wizard(page, "passo 2 -> 3")

    # Passo 3 — custos fixos e gastos variáveis
    audit_controls(page, "wizard-passo-3")
    loc, meta = choose_control(page, "custos fixos", r"fixed|fixo|fixos|fixas|moradia|aluguel|contas fixas|custo fixo",
                               exclude_rx=r"variable|variavel|variaveis|dia a dia",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and rx(r"fix", c["meta"])), None))
    ev["values"]["fixedCosts"] = set_money(page, loc, vals["fixedCosts"], meta, "custos fixos")["value"]
    loc, meta = choose_control(page, "gastos variáveis", r"variable|variavel|variaveis|dia a dia|gastos diarios|mercado|lazer|consumo",
                               exclude_rx=r"fixed|fixo|fixos",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and rx(r"variavel|variable|dia a dia", c["meta"])), None))
    ev["values"]["variableSpending"] = set_money(page, loc, vals["variableSpending"], meta, "gastos variáveis")["value"]
    ev["steps"].append(3)
    _advance_wizard(page, "passo 3 -> 4")

    # Passo 4 — dívidas e parcelas
    audit_controls(page, "wizard-passo-4")
    loc, meta = choose_control(page, "parcelas/dívidas", r"debt|divida|dividas|parcela|parcelas|emprestimo|financiamento",
                               exclude_rx=r"goal|objetivo|scenario|cenario|installment",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and rx(r"debt|divida|parcela", c["meta"])), None))
    ev["values"]["debtPayments"] = set_money(page, loc, vals["debtPayments"], meta, "dívidas/parcelas")["value"]
    ev["steps"].append(4)
    _advance_wizard(page, "passo 4 -> 5")

    # Passo 5 — teste do gasto
    audit_controls(page, "wizard-passo-5")
    loc, meta = choose_control(page, "título do cenário", r"scenario.?title|scenariotitle|scenario|cenario|teste do gasto|descricao|compra|gasto|o que voce pensa|titulo",
                               exclude_rx=r"goal|objetivo|amount|valor|mode|forma|installment|parcelas",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and c["type"] in ("", "text", "search") and not rx(r"valor|amount|parcela|installment", c["meta"])), None))
    if rx(r"scenario.?title|scenariotitle", meta.get("meta", "")) is False and not rx(r"scenario|cenario", meta.get("meta", "")):
        # fallback mais seguro: primeiro input de texto do passo
        loc, meta = choose_control(page, "título do cenário", r"cenario|scenario|teste do gasto|descricao|titulo",
                                   fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and c["type"] in ("", "text", "search")), None))
    ev["values"]["scenarioTitle"] = set_text(page, loc, vals["scenarioTitle"], "título do cenário")

    loc, meta = choose_control(page, "valor do cenário", r"scenario.?amount|scenarioamount|valor|amount|quanto|preco",
                               exclude_rx=r"goal|objetivo|parcela|installment|vezes",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "input" and rx(r"valor|amount|r\$", c["meta"] + " " + c["placeholder"])), None))
    ev["values"]["scenarioAmount"] = set_money(page, loc, vals["scenarioAmount"], meta, "valor do cenário")["value"]

    # Forma do gasto: radio/select ou opção clicável
    mode_done = False
    radio = page.locator("input[name='scenarioMode'][value='parcelado']").first
    if radio.count() > 0:
        try:
            lab = radio.locator("xpath=ancestor::label[1]")
            if lab.count() > 0 and lab.is_visible():
                lab.scroll_into_view_if_needed(timeout=2000)
                lab.click(timeout=3000)
            else:
                radio.check(force=True, timeout=2500)
            page.wait_for_timeout(300)
            if not radio.is_checked():
                radio.check(force=True, timeout=2500)
                page.wait_for_timeout(250)
            if radio.is_checked():
                mode_done = True
                ev["values"]["scenarioMode"] = "radio:parcelado"
        except Exception:
            mode_done = False
    mode_loc, mode_meta = find_control(page, r"scenario.?mode|scenariomode|forma|modo|pagamento|como (voce )?(vai|pretende)", tags=("select",))
    if not mode_done and mode_loc is not None:
        try:
            opts = mode_loc.locator("option").all_inner_texts()
            idx = next((i for i, t in enumerate(opts) if "parcelad" in fold(t)), None)
            if idx is None:
                vals_opts = mode_loc.locator("option").evaluate_all("(els) => els.map((e) => e.value)")
                idx = next((i for i, t in enumerate(vals_opts) if "parcelad" in fold(t)), None)
            if idx is not None:
                mode_loc.select_option(index=idx)
                mode_done = True
                ev["values"]["scenarioMode"] = f"select:{opts[idx].strip()}"
        except Exception:
            mode_done = False
    if not mode_done:
        clicked = click_text(page, r"^parcelado\b|^parcelado$|dividido em vezes|em parcelas|em quantas vezes", prefer=r"^parcelado|dividido em vezes", required=False)
        if clicked is not None:
            mode_done = True
            ev["values"]["scenarioMode"] = f"click:{clicked.get('name', '')[:40]}"
            page.wait_for_timeout(450)
    if not mode_done:
        controls = list_controls(page)
        raise CheckFail("passo 5: não encontrei a forma 'parcelado' (select ou opção). Controles: " + _control_summary(controls))

    loc, meta = choose_control(page, "número de parcelas", r"installments|installment|parcelas|vezes|numero de parcelas|nº de parcelas",
                               exclude_rx=r"scenario.?amount|valor",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and (c["type"] == "number" or rx(r"parcela|vezes|installment", c["meta"]))), None))
    ev["values"]["scenarioInstallments"] = set_integer(page, loc, vals["scenarioInstallments"], meta, "parcelas")["value"]

    loc, meta = choose_control(page, "campo livre de notas", r"notes|notas|observ|mais alguma|algo mais|livre|comentario|conte|detalhe",
                               fallback=lambda cs: next((c for c in cs if _usable(c) and c["tag"] == "textarea"), None))
    ev["values"]["notes"] = set_text(page, loc, vals["notes"], "notas livres")
    ev["steps"].append(5)
    _advance_wizard(page, "passo 5 -> 6")

    page.wait_for_timeout(450)
    gen = tag_clickable(page, r"gerar (meu )?mapa|gerar com ia|gerar diagnostico|gerar agora")
    fb = tag_text = page_text(page)
    if not gen.get("found") and not rx(r"revis|resumo|confira", fb):
        raise CheckFail("passo 6: revisão não apareceu após o passo 5 (botão 'Gerar meu mapa com IA' ausente)")
    ev["steps"].append(6)
    ev["review_text_len"] = len(fb)
    return ev


def ensure_example_ready(page) -> str:
    """Clica em 'Usar exemplo completo' e garante que estamos na revisão com botão de gerar. Retorna o nome do clique."""
    res = click_text(page, r"usar exemplo completo|exemplo completo|preencher com exemplo|usar exemplo|carregar exemplo", prefer=r"usar exemplo completo|exemplo completo", required=False)
    if res is None:
        raise CheckFail("botão 'Usar exemplo completo' não encontrado no wizard")
    page.wait_for_timeout(750)
    name = res.get("name", "exemplo")
    for _ in range(6):
        gen = tag_clickable(page, r"gerar (meu )?mapa|gerar com ia|gerar diagnostico|gerar agora")
        if gen.get("found"):
            return name
        adv = click_text(page, r"continuar|proximo|avancar|seguir|revisar|ver resumo|ver meu diagnostico", prefer=r"continuar|proximo|avancar|seguir", required=False)
        if adv is None:
            break
        page.wait_for_timeout(550)
    gen = tag_clickable(page, r"gerar (meu )?mapa|gerar com ia|gerar diagnostico|gerar agora")
    if gen.get("found"):
        return name
    raise CheckFail("após 'Usar exemplo completo' o botão 'Gerar meu mapa com IA' não apareceu")


def click_generate(page) -> None:
    click_text(page, r"gerar (meu )?mapa( com ia)?|gerar com ia|gerar diagnostico|gerar agora", prefer=r"gerar meu mapa|gerar mapa")


def restore_map(page, timeout_ms: int = 16000) -> tuple[str, bool, dict[str, Any]]:
    """Abre BASE_URL e tenta restaurar o mapa automaticamente. Retorna (status, precisou_clique, info)."""
    goto_base(page)
    if not wait_ready(page, 15000):
        return "not_ready", False, {}
    # pequeno tempo para o app montar o estado salvo
    page.wait_for_timeout(350)
    status, info, _ = wait_for_map(page, timeout_ms)
    if status == "ready":
        return status, False, info
    cont = click_text(page, r"continuar de onde parei|abrir (meu )?(ultimo )?mapa|continuar (meu )?mapa|retomar mapa|voltar ao meu mapa", required=False)
    if cont is not None:
        page.wait_for_timeout(500)
        status, info, _ = wait_for_map(page, 12000)
        if status == "ready":
            return status, True, info
    return status, False, info


# ---------------------------------------------------------------------------
# Fase landing (1440) + auditorias iniciais
# ---------------------------------------------------------------------------
def shot_ev(page, name: str, **kw) -> str | None:
    path = shot(page, name, **kw)
    if path and R.current is not None:
        rel = str(Path(path).relative_to(ROOT)).replace("\\", "/")
        if rel not in R.current.evidence:
            R.current.evidence.append(rel)
    return path


def close_any_modal(page) -> None:
    try:
        page.keyboard.press("Escape")
        page.wait_for_timeout(320)
        if page.evaluate("() => { const d = document.querySelector('[role=dialog], .modal.is-open, .modal'); if (!d) return false; const r = d.getBoundingClientRect(); return r.width > 10 && r.height > 10 && getComputedStyle(d).visibility !== 'hidden'; }"):
            btn = page.locator(".modal-close, [aria-label='Fechar'], [aria-label='fechar']").first
            if btn.count() > 0:
                btn.click(timeout=2500, force=True)
                page.wait_for_timeout(350)
    except Exception:
        pass


def focus_audit(page, max_tabs: int = 14) -> dict[str, Any]:
    try:
        page.evaluate("() => { window.scrollTo(0, 0); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")
    except Exception:
        pass
    page.wait_for_timeout(150)
    samples: list[dict[str, Any]] = []
    for _ in range(max_tabs):
        try:
            page.keyboard.press("Tab")
        except Exception:
            break
        page.wait_for_timeout(70)
        try:
            info = page.evaluate(r"""
            () => {
              const el = document.activeElement;
              if (!el || el === document.body || el === document.documentElement) return {none: true};
              const cs = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              const name = (el.innerText || el.getAttribute("aria-label") || el.getAttribute("title") || el.getAttribute("placeholder") || "").replace(/\s+/g, " ").trim().slice(0, 70);
              return {none: false, tag: el.tagName.toLowerCase(), name, outlineStyle: cs.outlineStyle, outlineWidth: parseFloat(cs.outlineWidth) || 0, boxShadow: cs.boxShadow, focusVisible: el.matches(":focus-visible"), w: Math.round(r.width), h: Math.round(r.height)};
            }
            """) or {}
        except Exception:
            break
        if info.get("none"):
            continue
        has_outline = info.get("outlineStyle") not in (None, "", "none") and (info.get("outlineWidth", 0) >= 1 or info.get("outlineStyle") == "auto")
        has_shadow = bool(info.get("boxShadow")) and info.get("boxShadow") != "none"
        has_bg = False
        if not has_outline and not has_shadow:
            try:
                has_bg = page.evaluate("""() => { const el=document.activeElement; if(!el) return false; const cs=getComputedStyle(el); return !!(cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') && el.matches(':focus-visible'); }""")
            except Exception:
                has_bg = False
        info["visible"] = bool(has_outline or has_shadow or has_bg)
        samples.append(info)
    failures = [s for s in samples if not s.get("visible")]
    return {"samples": samples, "failures": failures, "count": len(samples), "valid": sum(1 for s in samples if s.get("visible"))}


def landing_bytes_js(page) -> dict[str, Any]:
    try:
        return page.evaluate(r"""
        () => {
          const entries = performance.getEntriesByType("navigation").concat(performance.getEntriesByType("resource"));
          let bytes = 0;
          const hosts = {};
          for (const e of performance.getEntriesByType("resource")) {
            try { const h = new URL(e.name).host; hosts[h] = (hosts[h] || 0) + 1; } catch (err) {}
          }
          for (const e of entries) {
            const b = Number(e.transferSize || 0) || Number(e.encodedBodySize || 0) || 0;
            bytes += b;
          }
          return { bytes, count: entries.length, hosts };
        }
        """) or {}
    except Exception as exc:
        return {"error": str(exc), "bytes": 0}


def phase_landing(page) -> None:
    # L-01 -------------------------------------------------------------
    def t_l01():
        st = page.evaluate(READY_JS)
        R.check(st.get("ready"), f"landing não ficou pronta (title={st.get('title')!r})")
        shot_ev(page, "01-landing-1440.png")
        hdr = tag_header(page)
        txt = page_text(page)
        R.check(hdr.get("found"), "cabeçalho não encontrado na landing")
        R.note(f"header: {hdr.get('text', '')[:180]}")
        R.check(rx(r"money radar", hdr.get("text", "") + " " + txt), "marca 'Money Radar' ausente no cabeçalho/landing")
        h1s = page.evaluate("() => Array.from(document.querySelectorAll('h1')).filter((e) => { const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); return r.width>2 && r.height>2 && cs.display!=='none' && cs.visibility!=='hidden'; }).map((e) => (e.innerText||'').trim())") or []
        R.check(len(h1s) >= 1 and len(h1s[0]) >= 12, f"h1 ausente ou curto demais: {h1s[:1]}")
        R.note(f"h1: {h1s[0][:140]}")
        cta = tag_clickable(page, r"criar meu mapa gratis|criar meu mapa|comecar meu mapa|montar meu mapa|comecar agora")
        R.check(cta.get("found"), "CTA principal 'Criar meu mapa grátis' não encontrado")
        ex = tag_clickable(page, r"ver mapa de exemplo|mapa de exemplo|explorar exemplo|exemplo")
        R.check(ex.get("found"), "CTA secundário 'Ver mapa de exemplo' não encontrado")
        loader = page.evaluate("() => { const l = document.querySelector('#nx-loader'); if (!l) return false; const cs = getComputedStyle(l); const r = l.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; }")
        R.check(not loader, "loader antigo (#nx-loader) ainda visível")
    R.run("L-01", t_l01)

    # L-02 -------------------------------------------------------------
    def t_l02():
        txt = page_text(page)
        missing: list[str] = []
        checks = [
            ("como funciona", r"como funciona"),
            ("3 passos", r"3 passos|tres passos|em 3 etapas|em tres etapas|01\b.{0,240}02\b.{0,240}03\b"),
            ("o que a IA vê / insight", r"o que a ia (ve|enxerga|percebe|viu|percebeu)|o que a ia pode ver|exemplo de insight|insight"),
            ("comparação melhor x pior", r"melhor.{0,30}(x|vs\.?|versus).{0,30}pior"),
            ("privacidade", r"privacidade|seus dados|dados (ficam|sao)|nao (guardamos|armazenamos|vendemos)"),
        ]
        for name, pat in checks:
            if not rx(pat, txt):
                missing.append(name)
        faq_count = 0
        try:
            faq_count = int(page.evaluate("() => document.querySelectorAll('#duvidas details, .faq-item, .faq-list details').length") or 0)
        except Exception:
            faq_count = 0
        if faq_count < 3 and not rx(r"perguntas frequentes|duvidas frequentes|\bfaq\b|perguntas que", txt):
            missing.append("FAQ")
        elif faq_count:
            R.note(f"FAQ: {faq_count} perguntas em <details>")
        foot = page.evaluate("() => { const f = Array.from(document.querySelectorAll('footer, [role=contentinfo]')).find((e) => { const r=e.getBoundingClientRect(); return r.width>0 && r.height>0; }); return f ? f.innerText : ''; }") or ""
        if len(foot.strip()) < 20:
            missing.append("footer")
        elif not rx(r"educacao financeira|nao (e|constitui) (uma )?recomendacao|orientacao financeira|nao (e|constitui) aconselhamento", foot):
            missing.append("aviso no footer")
        if not has_text(page, r"planos|gratis.{0,80}pro"):
            missing.append("seção de planos")
        R.check(not missing, "seções de valor ausentes: " + ", ".join(missing))
        R.note("seções de valor localizadas; footer com aviso")
    R.run("L-02", t_l02)

    # L-03 -------------------------------------------------------------
    def t_l03():
        txt = page_text(page)
        probs: list[str] = []
        if not rx(r"\bgratis\b", txt) or not rx(r"\bpro\b", txt):
            probs.append("não menciona Grátis e Pro")
        if not rx(r"R\$\s*19,90|19,90\s*/\s*mes|19,90 por mes|19,90/mes", txt):
            probs.append("preço R$ 19,90/mês não encontrado")
        if not rx(r"sem cobranca real|nao (ha|existe|teremos|e cobrado)|nenhuma cobranca|nao cobramos|nada (e|sera) cobrado|sem (nenhuma )?cobranca|cobranca real|sem cartao|nao vamos cobrar|nao ha cobranca", txt):
            probs.append("aviso explícito de ausência de cobrança real não encontrado")
        R.check(not probs, "; ".join(probs))
        # CTA de plano abre modal de captura
        opened = False
        clicked_name = ""
        for pat in [r"quero o pro|assinar( o)? pro|desbloquear tudo|conhecer o pro|garantir minha vaga|entrar na lista|lista de espera|quero experimentar|testar o pro|garantir (meu )?acesso|quero minha vaga", r"ver planos|planos e precos|conhecer planos"]:
            res = click_text(page, pat, prefer=r"quero|garantir|assinar|desbloquear|lista|vaga", required=False)
            if res is None:
                continue
            clicked_name = res.get("name", "")
            page.wait_for_timeout(650)
            modal = tag_modal(page, "data-qa-modal-pro", require_email=True)
            if modal.get("found"):
                opened = True
                shot_ev(page, "01b-landing-modal-pro.png")
                close_any_modal(page)
                break
        R.check(opened, f"CTA de plano não abriu modal com campo de e-mail (último clique: {clicked_name!r})")
        R.note(f"modal aberto pelo CTA '{clicked_name}'")
    R.run("L-03", t_l03)

    # L-04 -------------------------------------------------------------
    def t_l04():
        info = tag_graph(page, "data-qa-graph-preview", 6000)
        R.check(info.get("found"), f"prévia do grafo (canvas/SVG) não encontrada na landing: {info}")
        loc = page.locator("[data-qa-graph-preview]").first
        try:
            loc.scroll_into_view_if_needed(timeout=3000)
            page.wait_for_timeout(500)
        except Exception:
            pass
        path = shot_ev(page, "01c-landing-preview-grafo.png", selector="[data-qa-graph-preview]")
        stats = analyze_shot(path)
        ok, msg = graph_pixels_ok(stats, light=True)
        R.check(ok, "prévia do grafo na landing: " + msg)
        R.note(f"prévia {info.get('kind')} {info.get('w')}x{info.get('h')}; {msg}")
        interactive = bool((info.get("containerControls") or 0) > 0 or info.get("cursor") in ("pointer", "grab", "grabbing", "crosshair") or (info.get("pointer") not in ("none", None) and info.get("aria")))
        R.check(interactive, f"prévia do grafo sem sinal de interação (cursor={info.get('cursor')!r}, pointer-events={info.get('pointer')!r}, controles no contêiner={info.get('containerControls')})")
        R.note(f"interação: cursor={info.get('cursor')}, pointer-events={info.get('pointer')}, controles no contêiner={info.get('containerControls')}")
        scroll_page(page, 0)
        page.wait_for_timeout(250)
    R.run("L-04", t_l04)

    # L-05 -------------------------------------------------------------
    def t_l05():
        scroll_page(page, 0)
        page.wait_for_timeout(250)
        path = SHOTS_DIR / "01-landing-1440.png"
        if not path.exists():
            shot_ev(page, "01-landing-1440.png")
        stats = analyze_shot(path)
        R.check(stats.get("available"), "screenshot da landing indisponível para análise de tema")
        R.check(stats["mean_lum"] >= 150 and stats["dark_frac"] <= 0.35,
                f"tema não parece claro/quente: luminância média={stats['mean_lum']}, fração escura={stats['dark_frac']} (esperado média>=150 e escuros<=0,35)")
        ident = identity_audit(page)
        fams = [fold(f.get("family", "")) for f in ident.get("fonts", [])]
        loaded = [fold(f.get("family", "")) for f in ident.get("fonts", []) if f.get("status") == "loaded"]
        R.check(any("fraunces" in f for f in loaded), f"Fraunces não carregada localmente (fontes: {sorted(set(fams))[:12]})")
        R.check(any("manrope" in f for f in loaded), f"Manrope não carregada localmente (fontes: {sorted(set(fams))[:12]})")
        if not any("jetbrains" in f for f in fams):
            R.note("JetBrains Mono não listada em document.fonts (verificar uso de dados/rótulos)")
        hdr = tag_header(page)
        R.check(hdr.get("found"), "cabeçalho não encontrado para checar símbolo")
        symbol = page.evaluate("() => { const h = document.querySelector('[data-qa-header]'); if (!h) return {ok:false}; const el = h.querySelector('svg, img'); if (!el) return {ok:false}; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return {ok: r.width>=14 && r.height>=14 && cs.display!=='none' && cs.visibility!=='hidden', w: Math.round(r.width), h: Math.round(r.height)}; }") or {}
        R.check(symbol.get("ok"), f"sem símbolo/logo gráfico visível no cabeçalho ({symbol})")
        # favicon próprio
        href = ident.get("iconHref", "")
        R.check(bool(href.strip()), "link de favicon ausente")
        from urllib.parse import urljoin, urlparse
        icon_url = urljoin(S.base_url + "/", href)
        R.check(not rx(r"nexora", href), f"favicon ainda aponta para Nexora: {href}")
        try:
            resp = page.request.get(icon_url, timeout=8000)
            body = resp.body()
            R.check(resp.status == 200 and len(body) > 40, f"favicon não carrega (status {resp.status}, {len(body)} bytes) em {icon_url}")
            R.check(_host(icon_url) in LOCAL_HOSTS, f"favicon externo: {icon_url}")
            R.note(f"favicon: {icon_url} ({resp.status}, {len(body)} bytes)")
        except CheckFail:
            raise
        except Exception as exc:
            raise CheckFail(f"não foi possível baixar o favicon {icon_url}: {exc}")
        # theme-color
        theme = ident.get("themeColor", "")
        if theme:
            light = hex_lightness(theme)
            R.check(light is None or light >= 120, f"theme-color escuro/antigo: {theme}")
            R.note(f"theme-color: {theme}")
        else:
            R.note("meta theme-color ausente (não obrigatório)")
        # barra de rolagem estilizada
        sc_ok = (ident.get("scrollRules", 0) > 0) or any("rgb" in str(ident.get(k, "")) for k in ("rootScrollbarColor", "bodyScrollbarColor"))
        R.check(sc_ok, "barra de rolagem não estilizada (sem regras ::-webkit-scrollbar/scrollbar-* nem scrollbar-color)")
        R.note(f"scrollbar: {ident.get('scrollRules')} regra(s) CSS; scrollbar-color root={ident.get('rootScrollbarColor')}")
        R.note(f"fundo body={ident.get('bodyBg')}; fontes carregadas: {sorted(set(loaded))[:6]}")
    R.run("L-05", t_l05)

    # L-06 -------------------------------------------------------------
    def t_l06():
        ident = identity_audit(page)
        title = ident.get("title", "")
        desc = ident.get("desc", "")
        probs = []
        if not rx(r"money radar", title):
            probs.append(f"title sem marca: {title!r}")
        if len(title) > 60:
            probs.append(f"title com {len(title)} caracteres (>60)")
        if len(desc) < 50 or len(desc) > 160:
            probs.append(f"meta description com {len(desc)} caracteres (esperado 50-160)")
        if not rx(r"financ|dinheiro|objetivo|mapa|ia\b|inteligencia", desc):
            probs.append("meta description sem proposta clara")
        if fold(ident.get("lang", "")) not in ("pt-br", "pt_br"):
            probs.append(f"lang={ident.get('lang')!r} (esperado pt-BR)")
        R.check(not probs, "; ".join(probs))
        R.note(f"title ({len(title)}): {title!r}")
        R.note(f"description ({len(desc)}): {desc[:140]!r}")
    R.run("L-06", t_l06)

    # L-07 -------------------------------------------------------------
    def t_l07():
        page.wait_for_timeout(300)
        data = landing_bytes_js(page)
        bytes_ = int(data.get("bytes") or 0)
        mb = bytes_ / 1_000_000
        R.note(f"transferência inicial: {bytes_} bytes ({mb:.2f} MB) em {data.get('count')} recursos; hosts={data.get('hosts')}")
        S.flow["landing_bytes"] = bytes_
        R.check(not S.external_requests, f"requisições a hosts externos: {S.external_requests[:5]}")
        R.check(bytes_ > 0, "não foi possível medir o peso inicial (transferSize=0)")
        R.check(bytes_ <= 2_500_000, f"peso inicial {mb:.2f} MB acima de 2,5 MB")
        R.note("todos os recursos são da mesma origem")
    R.run("L-07", t_l07)

    # Auditorias guardadas para critérios finais
    try:
        S.audit["landing_text"] = page_text(page)
        S.audit["landing_structure"] = audit_interactive(page, "landing")
        audit_controls(page, "landing")
        S.audit["focus"] = focus_audit(page, 14)
        S.audit["contrast_landing"] = contrast_audit(page)
        S.audit["identity"] = identity_audit(page)
    except Exception as exc:
        S.notes.append(f"auditorias da landing falharam: {exc}")


# ---------------------------------------------------------------------------
# Teclado: abrir wizard com Tab + Enter
# ---------------------------------------------------------------------------
def try_keyboard_open_wizard(page) -> tuple[bool, str, int]:
    scroll_page(page, 0)
    page.evaluate("() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }")
    page.wait_for_timeout(180)
    for i in range(1, 36):
        page.keyboard.press("Tab")
        page.wait_for_timeout(45)
        info = page.evaluate(r"""
        () => {
          const el = document.activeElement;
          if (!el || el === document.body) return {name: "", tag: ""};
          const name = (el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("title") || "").replace(/\s+/g, " ").trim();
          return {name, tag: el.tagName.toLowerCase()};
        }
        """) or {}
        if rx(r"criar meu mapa|comecar meu mapa|montar meu mapa", info.get("name", "")):
            page.keyboard.press("Enter")
            page.wait_for_timeout(800)
            opened = page.evaluate(r"""
            () => {
              const vis = (el) => { const cs=getComputedStyle(el); const r=el.getBoundingClientRect(); return cs.display!=='none' && cs.visibility!=='hidden' && r.width>2 && r.height>2; };
              const fields = Array.from(document.querySelectorAll("main input, main select, main textarea, form input, form select, form textarea, [class*='wizard'] input, [class*='wizard'] select, [class*='wizard'] textarea, input, select, textarea")).filter(vis).filter((el) => !["checkbox","radio","hidden","submit","button"].includes((el.getAttribute("type")||"").toLowerCase()));
              return fields.length >= 1;
            }
            """)
            return bool(opened), info.get("name", ""), i
    return False, "", 35


# ---------------------------------------------------------------------------
# Fase wizard + geração (W-01..W-04)
# ---------------------------------------------------------------------------
def phase_wizard_generation(page, ctx, browser) -> bool:
    kb_ok, kb_name, kb_tabs = try_keyboard_open_wizard(page)
    S.flow["keyboard_open"] = kb_ok
    S.flow["keyboard_open_name"] = kb_name
    S.flow["keyboard_open_tabs"] = kb_tabs
    if not kb_ok:
        try:
            open_wizard_by_click(page)
        except CheckFail as exc:
            S.flow["wizard_open_error"] = str(exc)
    S.flow["wizard_opened"] = "wizard_open_error" not in S.flow

    # W-01 -------------------------------------------------------------
    def t_w01():
        R.check("wizard_open_error" not in S.flow, f"não foi possível abrir o wizard: {S.flow.get('wizard_open_error')}")
        page.wait_for_timeout(350)
        ctrls = list_controls(page)
        R.check(len(ctrls) >= 1, f"wizard aberto sem campos visíveis (controles: {len(ctrls)})")
        txt = page_text(page)
        prog_text = rx(r"passo 1 de 6|etapa 1 de 6|1 de 6|1/6|passo 1/6|etapa 1/6|6 passos|seis passos|de 6", txt)
        prog_dom = False
        try:
            prog_dom = bool(page.evaluate(r"""() => {
              const els = Array.from(document.querySelectorAll("[role='progressbar'], progress, [class*='step'], [class*='progress'], [class*='dot'], [data-step]"));
              return els.some((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return cs.display !== 'none' && r.width > 4 && r.height > 4; });
            }"""))
        except Exception:
            pass
        R.check(prog_text or prog_dom, "indicador de progresso do wizard não encontrado")
        R.note(f"indicador de progresso: texto={prog_text}, dom={prog_dom}")
        ex = tag_clickable(page, r"usar exemplo completo|exemplo completo|usar exemplo")
        R.check(ex.get("found"), "botão 'Usar exemplo completo' ausente no wizard")
        audit_controls(page, "wizard-passo-1")
        audit_interactive(page, "wizard-passo-1")
        shot_ev(page, "02-wizard-inicio.png")
        R.note(f"wizard aberto via {'teclado' if S.flow.get('keyboard_open') else 'clique'}; controles={len(ctrls)}; '{ex.get('name')}'")
    R.run("W-01", t_w01)

    # W-02 -------------------------------------------------------------
    def t_w02():
        try:
            ev = manual_fill_wizard(page)
        except CheckFail:
            shot_ev(page, "02-wizard-falha.png")
            raise
        S.flow["wizard_manual"] = ev
        R.note("passos preenchidos: " + json.dumps(ev.get("steps")))
        R.note("valores lidos de volta: " + json.dumps(ev.get("values"), ensure_ascii=False)[:520])
        R.check(ev.get("voltar_ok") is not False, "botão Voltar não retornou ao passo anterior preservando o título digitado")
    R.run("W-02", t_w02)

    manual_ev = S.flow.get("wizard_manual")
    if manual_ev and manual_ev.get("voltar_ok") is False and R.is_pass("W-01"):
        res = R.results["W-01"]
        res.status = "FAIL"
        res.blocked = False
        res.error = "botão Voltar do wizard não voltou ao passo anterior preservando os dados"
    manual_ok = R.is_pass("W-02")
    manual_at_review = bool(manual_ev is not None or (manual_ok is False and tag_clickable(page, r"gerar (meu )?mapa|gerar com ia").get("found")))

    used_example = False
    example_name = ""
    if not manual_ok and not manual_at_review:
        # Recuperação: recarrega a landing e usa o exemplo completo para permitir os testes seguintes
        S.notes.append("W-02 falhou antes da revisão; tentando recuperar fluxo com 'Usar exemplo completo'")
        try:
            goto_base(page)
            if wait_ready(page, 15000):
                open_wizard_by_click(page)
                page.wait_for_timeout(450)
                example_name = ensure_example_ready(page)
                used_example = True
                S.flow["used_example"] = True
            else:
                S.flow["recovery_error"] = "landing não recarregou para recuperação"
        except Exception as exc:
            S.flow["recovery_error"] = str(exc)

    # W-03 -------------------------------------------------------------
    def t_w03():
        gen = tag_clickable(page, r"gerar (meu )?mapa|gerar com ia|gerar diagnostico|gerar agora")
        R.check(gen.get("found"), f"tela de revisão sem botão 'Gerar meu mapa com IA' (recuperação: {S.flow.get('recovery_error', 'sem erro')})")
        txt = page_text(page)
        missing: list[str] = []
        if not rx(r"quitar", txt) or not rx(r"8\.000|8 mil", txt):
            missing.append("objetivo/valor no resumo")
        hits = sum(1 for pat in [r"4\.200|4200", r"2\.100|2100|2\.1", r"1\.450|1450", r"480", r"3\.600|3600", r"10x|10 vezes|10 parcelas|10 de"] if rx(pat, txt))
        if hits < 2:
            missing.append("valores informados nos cartões de revisão")
        privacy_ok = bool(rx(r"privacidade|nao (guardamos|armazenamos|enviamos)|no seu (navegador|dispositivo)|localmente|seus dados", txt))
        S.flow["wizard_privacy_ok"] = privacy_ok
        if not privacy_ok:
            missing.append("aviso de privacidade")
        edit = tag_clickable(page, r"editar|alterar|corrigir|mudar resposta|revisar respostas|editar respostas|ajustar")
        if not edit.get("found"):
            missing.append("opção de editar respostas")
        S.flow["review_has_edit"] = bool(edit.get("found"))
        shot_ev(page, "03-wizard-revisao.png")
        audit_controls(page, "wizard-revisao")
        audit_interactive(page, "wizard-revisao")
        R.note(f"resumo: objetivo presente={rx(r'quitar', txt)}; cartões com valores={hits}; editar={edit.get('found')}")
        R.check(not missing, "revisão incompleta: " + ", ".join(missing) + (f" (fluxo exemplo: {example_name})" if used_example else ""))
    R.run("W-03", t_w03)

    # W-04 -------------------------------------------------------------
    def attempt(pg):
        install_gen_observer(pg)
        click_generate(pg)
        st, info, elapsed = wait_for_map(pg, 45000)
        obs = read_gen_observer(pg)
        return st, info, elapsed, obs

    def t_w04():
        nonlocal used_example
        status, info, elapsed, obs = "error", {}, 0.0, {}
        gen = tag_clickable(page, r"gerar (meu )?mapa( com ia)?|gerar com ia|gerar diagnostico|gerar agora")
        if gen.get("found"):
            status, info, elapsed, obs = attempt(page)
        else:
            S.notes.append("botão de gerar mapa ausente na revisão; tentando recuperação via exemplo completo")
        S.flow["gen_first_status"] = status
        if status != "ready":
            S.notes.append(f"primeira tentativa de geração terminou '{status}' ({elapsed:.1f}s); tentando via exemplo completo")
            try:
                goto_base(page)
                if wait_ready(page, 15000):
                    open_wizard_by_click(page)
                    page.wait_for_timeout(450)
                    example_name = ensure_example_ready(page)
                    used_example = True
                    S.flow["used_example"] = True
                    status, info, elapsed, obs = attempt(page)
            except Exception as exc:
                S.flow["gen_recovery_error"] = str(exc)
        S.flow["used_example"] = used_example
        S.flow["gen_obs"] = obs
        S.flow["generation_elapsed"] = round(elapsed, 1)
        S.flow["map_ready"] = status == "ready"
        R.note(f"status={status}; tempo={elapsed:.1f}s; via={'exemplo' if used_example else 'manual'}; etapas={obs.get('phrases')}; overlay={obs.get('loading')}; erro_observado={obs.get('error')}")
        if info:
            R.note(f"tela final: title={info.get('title')!r}; bigGraph={info.get('bigGraph')}; objetivo={info.get('objectivePill')}; meus={info.get('hasMeus')}; overlay={info.get('overlay')}")
        R.check(status == "ready", f"mapa não abriu após gerar (status={status}, {elapsed:.1f}s)")
        R.check(elapsed <= 45.0, f"geração demorou {elapsed:.1f}s (limite 45s)")
        R.check(bool(obs.get("loading") or obs.get("phrases")), "tela de carregamento não observada durante a geração")
        phrases = obs.get("phrases") or []
        R.check(len(phrases) >= 2, f"mensagens de etapa insuficientes no carregamento: {phrases} (observado {len(phrases)} de 4)")
        if S.api_mode == "demo":
            demo_ok = has_text(page, r"modo (de )?demonstracao|modo demo|demonstracao|mapa de exemplo|exemplo (ilustrativo|gerado)|relatorio de exemplo|\bexemplo\b")
            S.flow["demo_banner"] = demo_ok
            R.check(demo_ok, "modo demo não está claramente sinalizado na tela do mapa")
        snap = storage_snapshot(page)
        key, maps = find_maps_in_storage(snap)
        S.flow["storage_keys"] = sorted(snap.keys())
        R.check(bool(maps), f"relatório não encontrado no localStorage (chaves: {list(snap.keys())})")
        m = maps[0]
        R.check(isinstance(m.get("report"), dict) and len(m["report"].get("routes", [])) == 4, "mapa salvo no localStorage sem as 4 rotas")
        R.note(f"localStorage: chave '{key}', {len(maps)} mapa(s), meta.mode={m.get('meta', {}).get('mode')}, planDone={len(m.get('planDone') or {})}")
        if not (SHOTS_DIR / "04-mapa-1440.png").exists() or status == "ready":
            shot_ev(page, "04-mapa-1440.png")
    R.run("W-04", t_w04)

    if S.flow.get("map_ready"):
        try:
            S.flow["map_storage"] = ctx.storage_state()
        except Exception as exc:
            S.notes.append(f"não foi possível salvar storage_state do mapa: {exc}")
    return bool(S.flow.get("map_ready"))


# ---------------------------------------------------------------------------
# Mapa: cabeçalho, grafo, seções, zoom, lista e painel
# ---------------------------------------------------------------------------
def current_route(route_id: str) -> dict[str, Any] | None:
    if S.api_mode == "demo":
        for r in S.demo_report.get("routes", []):
            if r.get("id") == route_id:
                return r
    return None


def tag_graph_stage(page) -> dict[str, Any]:
    try:
        return page.evaluate(r"""
        () => {
          document.querySelectorAll("[data-qa-stage]").forEach((e) => e.removeAttribute("data-qa-stage"));
          const g = document.querySelector("[data-qa-graph]");
          if (!g) return {found: false};
          const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
          let el = g.parentElement;
          for (let i = 0; i < 7 && el && el !== document.body; i++, el = el.parentElement) {
            const btns = Array.from(el.querySelectorAll("button, [role='button']")).filter((b) => { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return r.width > 2 && r.height > 2 && cs.display !== "none" && cs.visibility !== "hidden"; });
            const names = btns.map((b) => fold([b.innerText || "", b.getAttribute("aria-label") || "", b.getAttribute("title") || ""].join(" ")).trim());
            if (names.some((t) => /zoom|aumentar|diminuir|ampliar|enquadrar|centralizar|ajustar|fit|redefinir|resetar|aproximar|afastar|recentrar|^\+$|^\-$/.test(t))) {
              el.setAttribute("data-qa-stage", "1");
              return { found: true, buttons: names.slice(0, 16) };
            }
          }
          return { found: false };
        }
        """) or {"found": False}
    except Exception as exc:
        return {"found": False, "error": str(exc)}


def phase_map(page) -> None:
    # Auditoria estrutural inicial do mapa
    try:
        scroll_page(page, 0)
        page.wait_for_timeout(300)
        audit_interactive(page, "mapa")
        audit_controls(page, "mapa")
    except Exception:
        pass

    # M-01 -------------------------------------------------------------
    def t_m01():
        scroll_page(page, 0)
        page.wait_for_timeout(250)
        hdr = tag_header(page)
        R.check(hdr.get("found"), "cabeçalho do mapa não encontrado")
        ht = hdr.get("text", "")
        txt = page_text(page)
        R.note(f"header ({hdr.get('position')}): {ht[:240]}")
        missing = []
        if not rx(r"money radar", ht):
            missing.append("marca Money Radar")
        if not rx(r"objetivo", ht + " " + txt):
            missing.append("pílula 'Objetivo:'")
        if S.api_mode == "demo":
            if not rx(r"quitar", ht):
                missing.append("objetivo do usuário no cabeçalho (Quitar...)")
            if not rx(r"8\.000|8 mil", ht + " " + txt):
                missing.append("valor do objetivo visível")
        if not (tag_clickable(page, r"meus mapas").get("found") or rx(r"meus mapas", ht)):
            missing.append("'Meus mapas'")
        if not (tag_clickable(page, r"novo teste|novo mapa|novo raio-x").get("found") or rx(r"novo teste", ht)):
            missing.append("'Novo teste'")
        if not rx(r"\bpro\b", ht):
            missing.append("selo/indicador Pro no cabeçalho")
        R.check(not missing, "cabeçalho do mapa sem: " + ", ".join(missing))
        shot_ev(page, "04-mapa-1440.png")
    R.run("M-01", t_m01)

    # M-02 -------------------------------------------------------------
    def t_m02():
        scroll_page(page, 0)
        page.wait_for_timeout(500)
        info = tag_graph(page, "data-qa-graph", 8000)
        R.check(info.get("found"), f"canvas/SVG do grafo não encontrado no mapa: {info}")
        S.audit["graph_main"] = info
        loc = page.locator("[data-qa-graph]").first
        try:
            loc.scroll_into_view_if_needed(timeout=3000)
            page.wait_for_timeout(450)
        except Exception:
            pass
        path = shot_ev(page, "04b-grafo-canvas.png", selector="[data-qa-graph]")
        stats = analyze_shot(path)
        ok, msg = graph_pixels_ok(stats, light=True)
        R.check(ok, "grafo: " + msg)
        vw, vh = 1440, 900
        R.check(info.get("w", 0) >= vw * 0.55, f"palco do grafo estreito demais no desktop: {info.get('w')}px de {vw}px (mínimo 55%)")
        R.check(info.get("h", 0) >= vh * 0.38, f"palco do grafo baixo demais no desktop: {info.get('h')}px de {vh}px (mínimo 38%)")
        R.note(f"grafo {info.get('kind')} {info.get('w')}x{info.get('h')}; aria={info.get('aria')!r}; {msg}")
        scroll_page(page, 0)
    R.run("M-02", t_m02)

    # M-07 -------------------------------------------------------------
    def t_m07():
        # rola em etapas para disparar renderizações tardias
        total = page.evaluate("() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)")
        for i in range(1, 6):
            scroll_page(page, int(total * i / 5))
            page.wait_for_timeout(220)
        scroll_page(page, "bottom")
        page.wait_for_timeout(350)
        txt = page_text(page)
        ftxt = fold(txt)
        missing: list[str] = []
        sections = [
            ("O que a IA viu", r"o que a ia (viu|ve|enxerga|percebeu)|insights?"),
            ("Causas prováveis", r"causas (provaveis|possiveis)|hipoteses"),
            ("Cenário 'E se você gastar assim?'", r"e se voce gastar assim|teste do gasto|se voce gastar assim|cenario"),
            ("Comparação melhor x pior", r"melhor.{0,20}(x|vs\.?|versus).{0,20}pior|comparacao (das|entre)|comparativo"),
            ("Plano de 30 dias", r"plano de 30 dias"),
            ("Pergunta de acompanhamento", r"pergunta que pode afinar|pergunta.{0,30}(radar|ia)|proxima pergunta|pergunta para (afinar|aprofundar|refletir)"),
            ("Aviso de educação financeira", r"educacao financeira|nao (e|constitui) (uma )?recomendacao|aconselhamento financeiro|orientacao financeira"),
        ]
        for name, pat in sections:
            if not rx(pat, txt):
                missing.append(name)
        R.check(not missing, "seções ausentes no mapa: " + ", ".join(missing))
        # Causas como hipóteses, não diagnóstico
        R.check(rx(r"hipotese|hipoteses|nao (sao|e) diagnostico|nao (sao|e) (verdades|certezas|diagnosticos)|possiveis causas|nao substitui (uma )?consultoria|nao sao afirmacoes", txt),
                "texto não deixa claro que causas prováveis são hipóteses, não diagnósticos")
        if S.api_mode == "demo" and S.demo_report:
            rep = S.demo_report
            ins_titles = [fold(i.get("title", "")) for i in rep.get("insights", [])]
            hit_ins = [t for t in ins_titles if t and t in ftxt]
            if len(hit_ins) < 2:
                missing.append(f"insights do relatório demo (achados {len(hit_ins)}/4)")
            causes = rep.get("causes", [])
            hit_causes = [fold(c.get("title", "")) for c in causes if fold(c.get("title", "")) in ftxt]
            if not hit_causes:
                missing.append("causas prováveis do relatório demo")
            sc = rep.get("scenario", {})
            sc_hits = sum(1 for key in ("headline", "immediateImpact", "goalImpact", "alternative") if fold(str(sc.get(key, "")))[:28] in ftxt)
            if sc_hits < 2:
                missing.append(f"cenário do relatório demo (campos localizados {sc_hits}/4)")
            comp = rep.get("comparison", {})
            comp_hits = sum(1 for key in ("best", "worst", "bottomLine") if fold(str(comp.get(key, "")))[:26] in ftxt)
            if comp_hits < 1:
                missing.append("comparação best/worst do relatório demo")
            plan_titles = [fold(p.get("title", "")) for p in rep.get("plan", [])]
            plan_hits = sum(1 for t in plan_titles if t and t in ftxt)
            if plan_hits < 2:
                missing.append(f"tarefas do plano demo (achadas {plan_hits}/{len(plan_titles)})")
            if fold(rep.get("followUpQuestion", ""))[:28] not in ftxt:
                missing.append("pergunta de acompanhamento do relatório demo")
            R.note(f"conteúdo demo: insights {len(hit_ins)}/4, causas {len(hit_causes)}/{len(causes)}, cenário {sc_hits}/4, comparação {comp_hits}/3, plano {plan_hits}/{len(plan_titles)}")
        R.check(not missing, "conteúdo obrigatório ausente/divergente: " + "; ".join(missing))
        try:
            S.audit["contrast_map"] = contrast_audit(page)
        except Exception:
            pass
        audit_interactive(page, "mapa")
        try:
            shot(page, "04d-mapa-completo-1440.png", full_page=True, timeout=25000)
            if R.current is not None:
                rel = "qa-artifacts/screenshots/04d-mapa-completo-1440.png"
                if rel not in R.current.evidence:
                    R.current.evidence.append(rel)
        except Exception:
            pass
        scroll_page(page, 0)
    R.run("M-07", t_m07)

    # M-03 -------------------------------------------------------------
    def t_m03():
        scroll_page(page, 0)
        page.wait_for_timeout(250)
        scroll_page(page, 1800)
        page.wait_for_timeout(350)
        mid = tag_header(page)
        scroll_page(page, "bottom")
        page.wait_for_timeout(450)
        hdr = tag_header(page)
        R.check(hdr.get("found"), "cabeçalho não encontrado após rolagem")
        below = tag_header(page)
        # usa o header fixo/sticky ou ancestral fixo: top deve continuar perto do topo
        info = page.evaluate(r"""
        () => {
          const h = document.querySelector("[data-qa-header]");
          if (!h) return {ok: false};
          const r = h.getBoundingClientRect();
          const cs = getComputedStyle(h);
          return {ok: r.top >= -2 && r.top <= 160 && r.height > 20 && r.bottom > 30, top: Math.round(r.top), bottom: Math.round(r.bottom), position: cs.position, text: (h.innerText || "").replace(/\s+/g, " ").slice(0, 120)};
        }
        """) or {}
        R.check(info.get("ok"), f"cabeçalho não permaneceu visível após rolar até o fim (top={info.get('top')}, bottom={info.get('bottom')}, position={info.get('position')})")
        R.check(rx(r"objetivo", info.get("text", "")), "objetivo não está visível no cabeçalho fixo após rolagem")
        R.note(f"cabeçalho fixo após rolagem: top={info.get('top')}, position={info.get('position')}, texto='{info.get('text', '')[:90]}'")
        scroll_page(page, 0)
    R.run("M-03", t_m03)

    # M-08 -------------------------------------------------------------
    def t_m08():
        scroll_page(page, 0)
        page.wait_for_timeout(300)
        info = tag_graph(page, "data-qa-graph", 8000)
        R.check(info.get("found"), "grafo não encontrado para testar zoom")
        loc = page.locator("[data-qa-graph]").first
        loc.scroll_into_view_if_needed(timeout=3000)
        page.wait_for_timeout(500)
        stage = tag_graph_stage(page)
        root = "[data-qa-stage='1']" if stage.get("found") else None
        base = shot(page, "zoom-base.png", selector="[data-qa-graph]")
        R.check(base is not None, "não foi possível capturar o grafo antes do zoom")
        found: dict[str, str] = {}
        patterns = {
            "in": [r"aumentar zoom|ampliar|zoom in|mais zoom|aumentar escala|aproximar", r"zoom \+", r"^\+$|^mais$"],
            "out": [r"diminuir zoom|reduzir zoom|zoom out|menos zoom|diminuir escala|afastar", r"zoom \-", r"^[-−]$|^menos$"],
            "fit": [r"enquadrar mapa|enquadrar|centralizar|ajustar (a )?visao|redefinir zoom|resetar zoom|resetar|visao geral|recentrar|^fit$"],
        }
        # 1) aumenta o zoom e mede o efeito ANTES de qualquer outro controle
        res_in = None
        for pat in patterns["in"]:
            res_in = click_text(page, pat, root_sel=root, required=False) if root else None
            if res_in is None:
                res_in = click_text(page, pat, required=False, prefer=r"zoom|aumentar|ampliar|aproximar")
            if res_in is not None:
                found["in"] = res_in.get("name", pat)
                break
        R.check(res_in is not None, f"controle de aumentar zoom não encontrado; botões do palco={stage.get('buttons')}")
        page.wait_for_timeout(800)
        after_in = shot(page, "zoom-in.png", selector="[data-qa-graph]")
        d_in = image_diff(base, after_in)
        # 2) roda do mouse sobre o canvas
        box = loc.bounding_box() or {}
        if box:
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            page.mouse.wheel(0, -600)
            page.wait_for_timeout(900)
        after_wheel = shot(page, "zoom-roda.png", selector="[data-qa-graph]")
        d_wheel = image_diff(after_in, after_wheel)
        d_wheel_base = image_diff(base, after_wheel)
        # 3) duplo clique enquadra
        box2 = loc.bounding_box() or {}
        if box2:
            page.mouse.dblclick(box2["x"] + box2["width"] / 2, box2["y"] + box2["height"] / 2)
            page.wait_for_timeout(1000)
        after_dbl = shot(page, "zoom-duplo-clique.png", selector="[data-qa-graph]")
        d_dbl = image_diff(after_in, after_dbl)
        d_dbl_base = image_diff(base, after_dbl)
        # 4) botões diminuir e enquadrar existem e são acionáveis
        for key in ("out", "fit"):
            got = None
            for pat in patterns[key]:
                got = click_text(page, pat, root_sel=root, required=False) if root else None
                if got is None:
                    got = click_text(page, pat, required=False, prefer=r"zoom|diminuir|enquadrar|centralizar|resetar|ajustar|recentrar|fit")
                if got is not None:
                    found[key] = got.get("name", pat)
                    page.wait_for_timeout(650)
                    break
        R.note(f"controles encontrados: {found}; botões do palco: {stage.get('buttons')}")
        R.note(f"diff pixels: zoom-in={d_in}; roda(vs após zoom)={d_wheel}; roda(vs base)={d_wheel_base}; duplo clique(vs após zoom)={d_dbl}; duplo clique(vs base)={d_dbl_base}")
        R.check(set(found.keys()) == {"in", "out", "fit"}, f"controles de zoom ausentes: encontrados {found}")
        R.check(d_in["changed_frac"] >= 0.008 or d_in["mean_diff"] >= 0.5, f"botão de aumentar zoom não alterou a visualização do grafo (diff {d_in})")
        R.check(d_wheel["changed_frac"] >= 0.005 or d_wheel_base["changed_frac"] >= 0.008, f"roda do mouse não deu zoom no grafo (diff {d_wheel})")
        R.check(d_dbl["changed_frac"] >= 0.004 or d_dbl_base["changed_frac"] >= 0.004, f"duplo clique não alterou/enquadrou o grafo (diff {d_dbl})")
    R.run("M-08", t_m08)

    # M-04, M-05, M-06 — modo lista e painel
    phase_list_panel(page)


def ev_path(name: str) -> str | None:
    p = SHOTS_DIR / name
    if p.exists():
        rel = str(p.relative_to(ROOT)).replace("\\", "/")
        if rel not in S.screenshots:
            S.screenshots.append(rel)
        return rel
    return None


def close_route_panel(page) -> None:
    try:
        page.keyboard.press("Escape")
        page.wait_for_timeout(350)
        loc = page.locator("[data-qa-panel]").first
        if loc.count() > 0 and loc.is_visible():
            res = click_text(page, r"fechar|close", root_sel="[data-qa-panel]", required=False)
            if res is not None:
                page.wait_for_timeout(350)
        page.evaluate("() => document.querySelectorAll('[data-qa-panel]').forEach((e) => e.removeAttribute('data-qa-panel'))")
    except Exception:
        pass


def _route_field_problems(panel_text: str, route: dict[str, Any] | None) -> tuple[list[str], dict[str, Any]]:
    pfold = fold(panel_text)
    missing: list[str] = []
    meta: dict[str, Any] = {}
    if not panel_text.strip():
        return ["painel vazio"], meta
    if route:
        if fold(route.get("title", "")) not in pfold:
            missing.append(f"título '{route.get('title')}'")
        if fold(route.get("quality", "")) not in pfold and fold(route.get("outcome", "")) not in pfold:
            missing.append(f"qualidade '{route.get('quality')}'")
        if str(route.get("score", "")) not in panel_text:
            missing.append(f"pontuação {route.get('score')}")
        summ = fold(route.get("summary", ""))[:26]
        if summ and summ not in pfold:
            missing.append("resumo")
        out = fold(route.get("outcome", ""))
        if out and out not in pfold:
            missing.append(f"resultado '{route.get('outcome')}'")
        steps = route.get("steps", []) or []
        step_hits = [s.get("title", "") for s in steps if fold(s.get("title", "")) in pfold]
        meta["step_hits"] = len(step_hits)
        if len(step_hits) < 2:
            missing.append(f"etapas ({len(step_hits)}/{len(steps)} títulos no painel)")
        risks = route.get("risks", []) or []
        risk_ok = any(fold(r)[:18] in pfold for r in risks if r) or rx(r"risco", pfold)
        if not risk_ok:
            missing.append("riscos")
        action_ok = bool(rx(r"acao|acoes|proximos passos|o que fazer|aplicar|concluir|marcar|comecar por|prioridade|recomendacao", pfold))
        meta["action_keyword"] = action_ok
        if not action_ok:
            # botões dentro do painel podem ser as ações
            action_ok = bool(meta.get("panel_buttons", 0) > 0) if "panel_buttons" in meta else False
            if not action_ok:
                missing.append("ações")
    else:
        for label, pat in [("qualidade", r"melhor|equilibrad|arriscad|pior"), ("pontuação/nota", r"\b\d{2}\b|\d+/\d+"), ("resumo", r"resumo"), ("resultado", r"resultado|desfecho"), ("etapas", r"etapa"), ("riscos", r"risco"), ("ações", r"acao|acoes|o que fazer|proximos passos")]:
            if not rx(pat, pfold):
                missing.append(label)
    return missing, meta


def _phase_list_panel_legacy(page) -> None:
    scroll_page(page, 0)
    page.wait_for_timeout(300)
    list_toggle = None
    for pat, pref in [
        (r"modo lista|ver (como |em )?lista|lista acessivel|visualizar (em )?lista|alternar (para )?(o )?modo lista|exibir (como )?lista", r"modo lista"),
        (r"^lista$|ver lista|exibir lista", r"lista"),
    ]:
        list_toggle = click_text(page, pat, prefer=pref, required=False)
        if list_toggle is not None:
            break
    list_mode_entered = list_toggle is not None
    if list_mode_entered:
        page.wait_for_timeout(850)
    list_txt = page_text(page)
    shot(page, "06-modo-lista-1440.png")
    # Se o toggle estava longe e a tela ficou no lugar errado, tenta mostrar o topo da lista
    if list_mode_entered:
        try:
            loc = page.locator("[data-qa-graph]").first
            page.wait_for_timeout(150)
        except Exception:
            pass

    routes = S.demo_report.get("routes", []) if (S.api_mode == "demo" and S.demo_report) else []
    by_id = {r.get("id"): r for r in routes}

    # ---- Itens da lista (M-06) ----
    list_missing: list[str] = []
    if not list_mode_entered:
        list_missing.append("botão de modo lista não encontrado/acionável")
    lfold = fold(list_txt)
    if routes:
        for rid, label in (("best", "melhor"), ("balanced", "equilibrado"), ("risky", "arriscado"), ("worst", "pior")):
            r = by_id.get(rid) or {}
            if fold(r.get("title", "")) not in lfold:
                list_missing.append(f"rota {label}: título '{r.get('title')}'")
            if label not in lfold and fold(r.get("outcome", "")) not in lfold:
                list_missing.append(f"rota {label}: qualidade")
        step_total = 0
        step_hits = 0
        for r in routes:
            for s in r.get("steps", []) or []:
                step_total += 1
                if fold(s.get("title", "")) in lfold:
                    step_hits += 1
        if step_hits < step_total or step_total == 0:
            list_missing.append(f"etapas na lista: {step_hits}/{step_total} títulos visíveis")
    else:
        for label, pat in (("melhor", r"melhor"), ("equilibrado", r"equilibrad"), ("arriscado", r"arriscad"), ("pior", r"pior")):
            if not rx(pat, list_txt):
                list_missing.append(f"qualidade {label} na lista")

    # ---- Teclado no modo lista (M-06 / A-04) ----
    keyboard_ok = False
    keyboard_note = ""
    kb_route = by_id.get("balanced") or by_id.get("risky") or by_id.get("best")
    kb_panel: dict[str, Any] = {"found": False}
    if list_mode_entered and kb_route:
        try:
            kb_pattern = fold(kb_route.get("title", "")) or r"equilibrado|arriscado"
            kb_info = tag_clickable(page, kb_pattern, prefer=fold(kb_route.get("title", "")) or r"equilibrado")
            if not kb_info.get("found"):
                kb_info = tag_clickable(page, r"equilibrado|arriscado|ver detalhes|abrir", prefer=r"equilibrado|arriscado")
            if kb_info.get("found"):
                kloc = page.locator(f"[data-qa-click='{kb_info['nonce']}']").first
                try:
                    kloc.evaluate("(el) => el.scrollIntoView({block: 'center', inline: 'nearest'})")
                    page.wait_for_timeout(90)
                    kloc.focus()
                except Exception:
                    pass
                page.keyboard.press("Enter")
                page.wait_for_timeout(850)
                kb_panel = tag_panel(page, kb_route)
                if not kb_panel.get("found"):
                    # tenta Espaço
                    try:
                        kloc.focus()
                    except Exception:
                        pass
                    page.keyboard.press("Space")
                    page.wait_for_timeout(850)
                    kb_panel = tag_panel(page, kb_route)
                if kb_panel.get("found"):
                    keyboard_ok = True
                    keyboard_note = f"Enter/Espaço abriu painel de '{kb_route.get('title') or kb_route.get('quality')}'"
                else:
                    keyboard_note = f"Enter/Espaço em '{kb_info.get('name')}' não abriu o painel da rota"
            else:
                keyboard_note = "item de rota focável não encontrado na lista"
        except Exception as exc:
            keyboard_note = f"erro ao testar teclado na lista: {str(exc).splitlines()[0]}"
        close_route_panel(page)
        if list_mode_entered:
            # garante que ainda estamos na lista após fechar o painel
            page.wait_for_timeout(250)
    else:
        keyboard_note = "modo lista não entrou ou sem rota de exemplo"
    S.flow["list_keyboard_ok"] = keyboard_ok
    S.flow["list_keyboard_note"] = keyboard_note

    # ---- M-04: clicar na rota "Melhor caminho" e abrir painel ----
    m04_details: list[str] = []
    m04_error = ""
    m04_ev: list[str] = []
    best_route = by_id.get("best")
    panel = {"found": False}
    panel_ok = False
    if not list_mode_entered:
        # última tentativa: controles de rota fora do modo lista
        click_text(page, r"melhor caminho", prefer=r"ver detalhes|abrir|detalhes", required=False)
        page.wait_for_timeout(800)
        panel = tag_panel(page, best_route)
    else:
        attempts: list[tuple[str, str | None]] = []
        if best_route:
            attempts.append((fold(best_route.get("title", "")), fold(best_route.get("title", ""))))
            attempts.append((fold(best_route.get("quality", "")) + r"|melhor caminho", r"melhor caminho"))
            attempts.append((fold(best_route.get("steps", [{}])[0].get("title", "")), None))
        else:
            attempts.append((r"melhor caminho|ver detalhes|abrir", r"melhor caminho"))
        for pat, pref in attempts:
            if not pat:
                continue
            res = click_text(page, pat, prefer=pref, required=False)
            if res is None:
                continue
            page.wait_for_timeout(850)
            panel = tag_panel(page, best_route)
            if panel.get("found"):
                break
        if not panel.get("found"):
            # talvez o item selecione com clique e precise de "Ver detalhes"
            res = click_text(page, r"ver detalhes|detalhes|abrir rota|abrir caminho|ver plano", prefer=r"detalhes|abrir", required=False)
            if res is not None:
                page.wait_for_timeout(800)
                panel = tag_panel(page, best_route)
    if not panel.get("found"):
        m04_error = "painel da rota não abriu ao clicar na rota/etapa (modo lista)" if list_mode_entered else "não foi possível selecionar uma rota: modo lista ausente e clique direto não abriu painel"
        m04_details.append(m04_error)
    else:
        m04_details.append(f"painel aberto: {panel.get('w')}x{panel.get('h')} px; texto {len(panel.get('text', ''))} chars")
        pbuttons = page.evaluate("() => { const p = document.querySelector('[data-qa-panel]'); return p ? p.querySelectorAll('button, a[href], [role=button]').length : 0; }") or 0
        missing, meta = _route_field_problems(panel.get("text", ""), best_route)
        if missing and meta.get("panel_buttons", 0) == 0 and "ações" in missing and pbuttons > 0:
            missing = [m for m in missing if m != "ações"]
            meta["action_keyword"] = True
        if missing:
            m04_error = "painel da rota incompleto; ausente: " + ", ".join(missing)
            m04_details.append(m04_error)
        else:
            panel_ok = True
            m04_details.append(f"campos verificados no painel (etapas encontradas: {meta.get('step_hits', '?')}; botões no painel: {pbuttons})")
        shot(page, "05-painel-rota-1440.png")
        if ev_path("05-painel-rota-1440.png"):
            m04_ev.append(ev_path("05-painel-rota-1440.png") or "")
        try:
            page.locator("[data-qa-panel]").first.screenshot(path=str(SHOTS_DIR / "05b-painel-elemento.png"), timeout=8000)
            if ev_path("05b-painel-elemento.png"):
                m04_ev.append(ev_path("05b-painel-elemento.png") or "")
        except Exception as exc:
            m04_details.append(f"print do elemento painel falhou: {str(exc).splitlines()[0]}")
    R.set("M-04", panel_ok, details=m04_details, evidence=[e for e in m04_ev if e], error=m04_error,
          steps=["Entrar no mapa gerado", "Ativar 'Modo lista'", "Clicar em 'Melhor caminho' / título da rota", "Verificar painel com título, qualidade, pontuação, resumo, resultado, etapas, riscos e ações"])

    # ---- M-05: alternar melhor <-> pior no painel ----
    m05_details: list[str] = []
    m05_ev: list[str] = []
    m05_error = ""
    m05_ok = False
    worst_route = by_id.get("worst")
    if not panel.get("found") or not panel_ok:
        m05_error = "não foi possível testar a alternância: painel da rota (melhor caminho) não abriu completo"
        m05_details.append(m05_error)
    else:
        best_txt = panel.get("text", "")
        toggle = None
        for pat, pref in [(r"pior caminho|ver pior|pular para (o )?pior|comparar com (o )?pior|ir para (o )?pior", r"pior caminho"), (r"^pior$|pior", r"pior")]:
            toggle = click_text(page, pat, root_sel="[data-qa-panel]", prefer=pref, required=False)
            if toggle is not None:
                break
        if toggle is None:
            m05_error = "botão de alternar para 'Pior caminho' não encontrado dentro do painel"
            m05_details.append(m05_error)
        else:
            page.wait_for_timeout(900)
            worst_panel = tag_panel(page, worst_route)
            shot(page, "05c-painel-pior.png")
            if ev_path("05c-painel-pior.png"):
                m05_ev.append(ev_path("05c-painel-pior.png") or "")
            if not worst_panel.get("found"):
                m05_error = f"após clicar em '{toggle.get('name')}' o painel não exibiu o pior caminho"
                m05_details.append(m05_error)
            else:
                wtxt = worst_panel.get("text", "")
                wfold = fold(wtxt)
                missing_w: list[str] = []
                if worst_route:
                    if fold(worst_route.get("title", "")) not in wfold:
                        missing_w.append("título do pior caminho")
                    if fold(worst_route.get("outcome", "")) not in wfold and str(worst_route.get("score", "")) not in wtxt:
                        missing_w.append("resultado/pontuação do pior caminho")
                else:
                    if not rx(r"pior", wfold):
                        missing_w.append("qualidade pior")
                if fold(wtxt) == fold(best_txt):
                    missing_w.append("conteúdo não mudou em relação ao melhor caminho")
                if missing_w:
                    m05_error = "alternância para pior caminho falhou: " + ", ".join(missing_w)
                    m05_details.append(m05_error)
                else:
                    m05_details.append(f"clique em '{toggle.get('name')}' abriu o pior caminho (título/resultado atualizados)")
                    # volta para melhor
                    back = click_text(page, r"melhor caminho|ver melhor|pular para (o )?melhor|voltar para (o )?melhor", root_sel="[data-qa-panel]", prefer=r"melhor caminho", required=False)
                    if back is None:
                        back = click_text(page, r"^melhor$|melhor", root_sel="[data-qa-panel]", prefer=r"melhor", required=False)
                    if back is None:
                        m05_error = "botão de voltar para 'Melhor caminho' não encontrado no painel"
                        m05_details.append(m05_error)
                    else:
                        page.wait_for_timeout(900)
                        back_panel = tag_panel(page, best_route)
                        btxt = back_panel.get("text", "") if back_panel.get("found") else ""
                        back_ok = bool(back_panel.get("found") and (not best_route or fold(best_route.get("title", "")) in fold(btxt)))
                        if back_ok:
                            m05_ok = True
                            m05_details.append(f"clique em '{back.get('name')}' voltou ao melhor caminho")
                        else:
                            m05_error = "alternância de volta para o melhor caminho não restaurou o painel"
                            m05_details.append(m05_error)
    R.set("M-05", m05_ok, details=m05_details, evidence=m05_ev, error=m05_error,
          steps=["Abrir painel do Melhor caminho no modo lista", "Clicar em 'Pior caminho' no painel", "Conferir título/resultado do pior caminho", "Clicar em 'Melhor caminho' e conferir retorno"])

    # ---- M-06: sair do modo lista / voltar ao grafo ----
    close_route_panel(page)
    exit_info = None
    for pat in [r"modo grafo|ver (como |em )?grafo|voltar ao grafo|exibir grafo|visualizar grafo|mapa interativo|ver mapa interativo|exibir mapa", r"modo lista|ver (como |em )?lista|lista acessivel|exibir (como )?lista"]:
        if exit_info is not None:
            break
        exit_info = click_text(page, pat, prefer=r"grafo|mapa|modo lista", required=False)
        if exit_info is not None:
            page.wait_for_timeout(800)
    g_after = tag_graph(page, "data-qa-graph", 8000)
    graph_restored = bool(g_after.get("found"))
    m06_missing = list(list_missing)
    if not keyboard_ok:
        m06_missing.append("seleção por teclado: " + (keyboard_note or "falhou"))
    if not graph_restored:
        m06_missing.append("não foi possível voltar ao modo grafo após a lista (canvas não visível)")
    m06_ok = not m06_missing
    m06_error = "" if m06_ok else "modo lista: " + "; ".join(m06_missing)
    m06_details = [keyboard_note, f"lista: {len(routes)} rotas de exemplo verificadas" if routes else "lista verificada sem demo", f"saída: clique '{exit_info.get('name') if exit_info else None}'; canvas restaurado={graph_restored}"]
    if list_missing:
        m06_details.extend(list_missing[:6])
    R.set("M-06", m06_ok, details=m06_details, evidence=[e for e in [ev_path("06-modo-lista-1440.png")] if e], error=m06_error,
          steps=["No mapa, ativar 'Modo lista'", "Conferir 4 rotas e 12 etapas", "Focar uma rota e pressionar Enter/Espaço", "Sair do modo lista e conferir retorno ao grafo"])
    try:
        scroll_page(page, 0)
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Pro: paywall, modal, lead e ativação demonstrativa
# ---------------------------------------------------------------------------
def open_pro_modal(page) -> tuple[dict[str, Any], str]:
    existing = tag_modal(page, "data-qa-modal-pro", require_email=True)
    if existing.get("found"):
        return existing, ""
    total = page.evaluate("() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)")
    for frac in (0.45, 0.7, 1.0, 0.85):
        scroll_page(page, int(total * frac))
        page.wait_for_timeout(260)
    clicked_name = ""
    patterns = [
        (r"desbloquear tudo|desbloquear (o )?pro|liberar (o )?pro|quero o pro|conhecer o pro|assinar (o )?pro|garantir minha vaga", r"desbloquear tudo|quero o pro|desbloquear"),
        (r"quero minha vaga|quero garantir|garantir (meu )?acesso|entrar na lista|lista de espera|quero experimentar|testar (o )?pro|conhecer beneficios", r"quero|garantir|lista"),
        (r"ver planos|beneficios do pro|planos e precos|desbloquear", r"pro|desbloquear|planos"),
    ]
    for pat, pref in patterns:
        res = click_text(page, pat, prefer=pref, required=False)
        if res is None:
            continue
        clicked_name = res.get("name", "")
        page.wait_for_timeout(800)
        modal = tag_modal(page, "data-qa-modal-pro", require_email=True)
        if modal.get("found"):
            return modal, clicked_name
    return {"found": False}, clicked_name


def phase_pro(page) -> None:
    S.flow["pro_modal"] = {"found": False}

    # PRO-01 -----------------------------------------------------------
    def t_pro01():
        total = page.evaluate("() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)")
        for frac in (0.45, 0.7, 1.0, 0.85):
            scroll_page(page, int(total * frac))
            page.wait_for_timeout(260)
        scroll_page(page, int(total * 0.85))
        page.wait_for_timeout(250)
        txt = page_text(page)
        missing: list[str] = []
        if not rx(r"\bgratis\b", txt) or not rx(r"\bpro\b", txt):
            missing.append("menção Grátis x Pro")
        benefit_hits = 0
        for label, pat in [
            ("mapas ilimitados", r"mapas ilimitados|mapas sem limite|ilimitad"),
            ("comparação detalhada", r"comparacao|comparar (cenarios|rotas|caminhos)"),
            ("plano completo", r"plano (de 30 dias )?completo|todas as tarefas|aprofundamento"),
            ("exportar", r"exportar|exportacao|pdf"),
            ("reavaliar", r"reavaliar|reavaliacao"),
        ]:
            if rx(pat, txt):
                benefit_hits += 1
        if benefit_hits < 2:
            missing.append("benefícios do Pro (mapas ilimitados, comparação, plano completo, exportar, reavaliar)")
        if not rx(r"sem cobranca real|nao (ha|existe|teremos) cobranca|nenhuma cobranca|nao cobramos|nada (e|sera) cobrado|sem (nenhuma )?cobranca|cobranca real|nenhum pagamento|sem cartao|nao vamos cobrar|nao ha cobranca", txt):
            missing.append("aviso de ausência de cobrança real na seção Pro")
        R.check(not missing, "seção Pro/paywall: " + ", ".join(missing))
        modal, clicked = open_pro_modal(page)
        R.check(modal.get("found"), f"clicar no CTA Pro ('{clicked}') não abriu modal com campo de e-mail")
        S.flow["pro_modal"] = modal
        S.flow["pro_cta"] = clicked
        shot_ev(page, "09-modal-pro-1440.png")
        R.note(f"paywall: {benefit_hits}/5 benefícios citados; CTA '{clicked}' abriu modal {modal.get('w')}x{modal.get('h')}")
    R.run("PRO-01", t_pro01)

    # PRO-02 -----------------------------------------------------------
    def t_pro02():
        modal = tag_modal(page, "data-qa-modal-pro", require_email=True)
        if not modal.get("found"):
            modal, clicked = open_pro_modal(page)
            S.flow["pro_modal"] = modal
        R.check(modal.get("found"), "modal Pro não está aberto com campo de e-mail")
        mtext = modal.get("text", "") or page_text(page, "[data-qa-modal-pro]")
        missing: list[str] = []
        feat_hits = sum(1 for pat in [r"mapas ilimitados|ilimitad", r"aprofundamento|todas as rotas|todos os caminhos", r"plano de 30 dias|plano completo", r"comparacao", r"exportar|pdf"] if rx(pat, mtext))
        if feat_hits < 2:
            missing.append("benefícios no modal")
        price_in_modal = bool(rx(r"R\$\s*19,90|19,90\s*/\s*mes|19,90 por mes", mtext))
        price_context = bool(rx(r"R\$\s*19,90|19,90\s*/\s*mes|19,90 por mes", (S.audit.get("landing_text", "") or "") + "\n" + page_text(page)))
        if not (price_in_modal or price_context):
            missing.append("preço R$ 19,90/mês (modal, landing ou seção Pro)")
        elif not price_in_modal:
            R.note("preço R$ 19,90/mês não é repetido dentro do modal; aparece na landing e na seção Pro do mapa")
        if not rx(r"nao ha cobranca real|nenhuma cobranca|nao (e|sera|foi) cobrad|sem cobranca|nenhum pagamento|nao existe cobranca|cobranca real", mtext):
            missing.append("aviso de que não há cobrança real")
        if not rx(r"usamos seu e-mail|apenas para avisar|sem spam|apenas seu e-mail|sem cpf|nao compartilhamos|seus dados|privacidade|lista de interesse|dados financeiros do seu raio-x nao entram|somente (o )?seu e-mail", mtext):
            missing.append("nota de privacidade/uso do e-mail")
        ctrl_errors = audit_controls(page, "modal-pro", root_sel="[data-qa-modal-pro]")
        if ctrl_errors:
            missing.append("campo sem rótulo: " + "; ".join(ctrl_errors))
        controls = list_controls(page, "[data-qa-modal-pro]")
        email_c = next((c for c in controls if c.get("type") == "email" or c.get("name") == "email"), None)
        if email_c is None:
            missing.append("input de e-mail")
        audit_interactive(page, "modal-pro")
        shot_ev(page, "09-modal-pro-1440.png") if (SHOTS_DIR / "09-modal-pro-1440.png").exists() else shot(page, "09-modal-pro-1440.png")
        R.check(not missing, "modal Pro: " + ", ".join(missing))
        # e-mail inválido
        email_loc = page.locator("[data-qa-modal-pro] input[type='email'], [data-qa-modal-pro] input[name='email'], #pro-email").first
        R.check(email_loc.count() > 0, "input de e-mail não localizado no modal")
        email_loc.fill("email-invalido")
        before_req = len([r for r in S.requests if r["path"] == "/api/leads"])
        S.expect_lead_400 = True
        try:
            sub = click_text(page, r"quero minha vaga|quero garantir|enviar|entrar na lista|avisar|garantir|participar|reservar|quero|confirmar", root_sel="[data-qa-modal-pro]", prefer=r"quero minha vaga|quero|enviar", required=True)
            page.wait_for_timeout(650)
        finally:
            page.wait_for_timeout(500)
            S.expect_lead_400 = False
        m_after = tag_modal(page, "data-qa-modal-pro", require_email=True)
        mtext2 = m_after.get("text", "") or page_text(page, "[data-qa-modal-pro]")
        after_req = len([r for r in S.requests if r["path"] == "/api/leads"])
        error_shown = bool(rx(r"confira o e-mail|e-mail invalido|email invalido|informe um e-mail|digite um e-mail|parece faltar|e-mail valido|endereco de e-mail|nao parece (ser )?um e-mail|e-mail incompleto", mtext2))
        success_text = bool(rx(r"interesse registrado|recebemos|tudo certo|obrigado|avisaremos|em breve", mtext2))
        R.check(m_after.get("found"), "modal fechou ao enviar e-mail inválido")
        R.check(error_shown, "e-mail inválido não exibiu mensagem de validação no modal")
        R.check(not success_text, "e-mail inválido exibiu confirmação de sucesso indevida")
        R.check(after_req == before_req, f"frontend enviou POST /api/leads mesmo com e-mail inválido ({after_req - before_req} envio(s))")
        announce = False
        try:
            announce = bool(page.evaluate(r"""() => {
              const m = document.querySelector("[data-qa-modal-pro]") || document;
              const alerts = Array.from(m.querySelectorAll("[role='alert'], [aria-live='assertive'], [aria-live='polite']")).filter((e) => (e.innerText || "").trim().length > 0);
              const invalid = m.querySelector("input[aria-invalid='true'], input[aria-errormessage]");
              return alerts.length > 0 || !!invalid;
            }"""))
        except Exception:
            pass
        S.flow["invalid_email_announced"] = announce
        R.note(f"e-mail inválido: erro visível={error_shown}; anunciável={announce}; POSTs extras={after_req - before_req}; botão '{sub.get('name')}'")
        # Consentimento: #pro-consent nasce desmarcado e enviar sem marcar não pode gravar lead
        consent_loc = page.locator("[data-qa-modal-pro] #pro-consent, #pro-consent").first
        R.check(consent_loc.count() > 0, "checkbox de consentimento #pro-consent ausente no modal Pro")
        R.check(not consent_loc.is_checked(), "checkbox de consentimento #pro-consent veio pré-marcado (deve iniciar desmarcado)")
        consent_valid_email = f"qa+e2e+{datetime.now().strftime('%Y%m%d%H%M%S')}@exemplo.com"
        email_loc = page.locator("[data-qa-modal-pro] input[type='email'], [data-qa-modal-pro] input[name='email'], #pro-email").first
        email_loc.fill(consent_valid_email)
        cons_before = len([r for r in S.requests if r["path"] == "/api/leads"])
        cons_click = click_text(page, r"quero minha vaga", root_sel="[data-qa-modal-pro]", prefer=r"quero minha vaga", required=True)
        page.wait_for_timeout(750)
        cons_text = page_text(page, "[data-qa-modal-pro]") or page_text(page)
        cons_err = rx(r"consentimento|marque a caixinha|marque o checkbox|caixinha de consentimento|autorizo", cons_text)
        cons_after = len([r for r in S.requests if r["path"] == "/api/leads"])
        cons_success = rx(r"interesse registrado|recebemos seu interesse|registrado com sucesso", cons_text)
        cons_announce = False
        try:
            cons_announce = bool(page.evaluate(r"""() => {
              const m = document.querySelector("[data-qa-modal-pro]") || document;
              const alerts = Array.from(m.querySelectorAll("[role='alert'], [aria-live='assertive'], [aria-live='polite']")).filter((e) => (e.innerText || "").trim().length > 0);
              const invalid = m.querySelector("#pro-consent[aria-invalid='true'], input[aria-errormessage]");
              return alerts.length > 0 || !!invalid;
            }"""))
        except Exception:
            pass
        lead_file_probe = ROOT / "data" / "leads.jsonl"
        file_has_email = bool(lead_file_probe.exists() and consent_valid_email in lead_file_probe.read_text(encoding="utf-8", errors="replace"))
        R.check(cons_err, "enviar com o consentimento desmarcado não exibiu erro pedindo para marcar a caixinha")
        R.check(not cons_success, "enviar sem consentimento exibiu confirmação de sucesso indevida")
        R.check(cons_after == cons_before, f"frontend enviou POST /api/leads sem consentimento ({cons_after - cons_before} envio(s))")
        R.check(not file_has_email, "data/leads.jsonl contém o e-mail do envio sem consentimento (lead gravado indevidamente)")
        consent_after = page.locator("[data-qa-modal-pro] #pro-consent, #pro-consent").first
        R.check(consent_after.count() > 0 and not consent_after.is_checked(), "checkbox de consentimento não permaneceu desmarcado após o erro")
        S.flow["consent_required_ok"] = True
        S.flow["consent_error_announced"] = cons_announce
        R.note(f"sem consentimento: erro visível={cons_err} (anunciável={cons_announce}); POSTs extras={cons_after - cons_before}; arquivo contém e-mail={file_has_email}; botão '{cons_click.get('name')}'")
    R.run("PRO-02", t_pro02)

    # PRO-03 -----------------------------------------------------------
    def t_pro03():
        R.check(R.is_pass("PRO-02") or tag_modal(page, "data-qa-modal-pro", require_email=True).get("found"),
                "pré-requisito: modal Pro com formulário não está disponível")
        modal = tag_modal(page, "data-qa-modal-pro", require_email=True)
        R.check(modal.get("found"), "modal Pro não está aberto para o envio válido")
        stamp = datetime.now().strftime("%Y%m%d%H%M%S")
        email = f"qa+e2e+{stamp}@exemplo.com"
        S.lead_email = email
        email_loc = page.locator("[data-qa-modal-pro] input[type='email'], [data-qa-modal-pro] input[name='email'], #pro-email").first
        email_loc.fill(email)
        consent_loc = page.locator("[data-qa-modal-pro] #pro-consent, #pro-consent").first
        R.check(consent_loc.count() > 0, "checkbox de consentimento #pro-consent ausente no modal Pro")
        if not consent_loc.is_checked():
            try:
                consent_loc.check(force=True, timeout=2500)
            except Exception:
                try:
                    consent_loc.evaluate("(el) => el.click()")
                except Exception:
                    pass
            page.wait_for_timeout(200)
        R.check(consent_loc.is_checked(), "não foi possível marcar o checkbox de consentimento #pro-consent")
        S.flow["consent_checked_before_submit"] = True
        status = 0
        body: dict[str, Any] = {}
        post: dict[str, Any] = {}
        raw_post = ""
        try:
            with page.expect_response(lambda r: "/api/leads" in r.url and r.request.method == "POST", timeout=12000) as resp_info:
                click_text(page, r"quero minha vaga|quero garantir|enviar|entrar na lista|avisar|garantir|participar|reservar|quero|confirmar", root_sel="[data-qa-modal-pro]", prefer=r"quero minha vaga|quero|enviar", required=True)
            resp = resp_info.value
            status = resp.status
            try:
                body = resp.json()
            except Exception:
                body = {}
            raw_post = resp.request.post_data or ""
            post = json.loads(raw_post) if raw_post else {}
        except PWTimeout:
            raise CheckFail("POST /api/leads não foi observado ao enviar e-mail válido (timeout 12s)")
        page.wait_for_timeout(900)
        m2 = tag_modal(page, "data-qa-modal-pro", require_email=False, hint=r"pro|interesse registrado|demonstracao|lista de interesse")
        mtext = (m2.get("text") if m2.get("found") else "") or page_text(page)
        R.note(f"lead: POST /api/leads -> HTTP {status}, body ok={body.get('ok')}, payload keys={sorted(post.keys())}, email={email}")
        R.check(status == 201, f"POST /api/leads retornou HTTP {status} (esperado 201)")
        R.check(body.get("ok") is True, f"resposta de /api/leads sem ok=true: {body}")
        allowed = {"email", "source", "interest", "consent"}
        keys = set(post.keys())
        R.check(keys == allowed, f"payload do lead deve conter exatamente email/source/interest/consent; encontrado {sorted(keys)} (faltando={sorted(allowed - keys)}, sobrando={sorted(keys - allowed)})")
        R.check(fold(post.get("email", "")) == fold(email), f"e-mail no payload difere do digitado: {post.get('email')!r}")
        R.check(post.get("consent") is True, f"payload do lead sem consent=true: {post.get('consent')!r}")
        R.check(bool(str(post.get("interest", "")).strip()) and str(post.get("interest")) == "pro", f"interest inesperado no payload: {post.get('interest')!r}")
        R.check(bool(str(post.get("source", "")).strip()), f"source ausente no payload: {post.get('source')!r}")
        forbidden_payload = [k for k in keys if rx(r"income|renda|reserve|reserva|fixed|variable|debt|divida|scenario|notes|amount|valor|salario|cartao|goal|objetivo", k)]
        R.check(not forbidden_payload, f"payload do lead contém campos financeiros/obsoletos: {forbidden_payload}")
        R.check(not rx(r"4\.?200|2\.?100|1\.?450|3\.?600|8\.?000|salario cai|limite do cartao|quitar", raw_post), "payload do lead contém valores/notas financeiras do raio-x")
        success = bool(rx(r"interesse registrado|recebemos|tudo certo|obrigado|na lista|avisaremos|em breve|registrado|sucesso|confirmado", mtext))
        R.check(success, "UI não confirmou o registro do interesse após o envio")
        shot_ev(page, "09b-modal-pro-sucesso.png")
        S.flow["lead_email"] = email
        S.flow["lead_status"] = status
        S.flow["lead_payload_keys"] = sorted(keys)
        # Verifica gravação local sanitizada
        local = _host(S.base_url) in LOCAL_HOSTS
        file_ok = False
        file_detail = ""
        leads_file = ROOT / "data" / "leads.jsonl"
        if local:
            for _ in range(8):
                if leads_file.exists():
                    lines = [ln for ln in leads_file.read_text(encoding="utf-8", errors="replace").splitlines() if ln.strip()]
                    for ln in reversed(lines[-20:]):
                        try:
                            obj = json.loads(ln)
                        except Exception:
                            continue
                        if fold(obj.get("email", "")) == fold(email):
                            saved_keys = set(obj.keys())
                            expected_saved = {"id", "email", "source", "interest", "consent", "consentVersion", "createdAt"}
                            file_ok = saved_keys == expected_saved and obj.get("consent") is True and fold(obj.get("email", "")) == fold(email)
                            file_detail = f"chave(s) no arquivo: {sorted(saved_keys)}; interest={obj.get('interest', '')!r}; source={obj.get('source', '')!r}; consent={obj.get('consent')!r}; consentVersion={obj.get('consentVersion', '')!r}"
                            break
                if file_ok:
                    break
                page.wait_for_timeout(200)
            R.check(file_ok, f"data/leads.jsonl não contém o lead de QA com exatamente id/email/source/interest/consent/consentVersion/createdAt e consent=true ({file_detail or 'linha não encontrada'})")
            R.check("goal" not in file_detail and "objetivo" not in fold(file_detail), f"arquivo de leads contém campo goal/objetivo: {file_detail}")
            R.note("data/leads.jsonl: " + file_detail)
        else:
            R.note("BASE_URL não é local; gravação em data/leads.jsonl não verificada")
        R.note("confirmação visível na UI; payload sem dados financeiros")
    R.run("PRO-03", t_pro03)

    # PRO-04 -----------------------------------------------------------
    def t_pro04():
        activated_now = False
        act_name = ""
        modal = tag_modal(page, "data-qa-modal-pro", require_email=False, hint=r"pro|interesse|demonstracao")
        # se o modal de sucesso fechou sozinho, reabre
        if not modal.get("found"):
            maybe = tag_clickable(page, r"continuar explorando|agora nao|fechar")
            if maybe.get("found"):
                pass
        attempts: list[tuple[str | None, str, str]] = []
        if modal.get("found"):
            attempts += [
                ("[data-qa-modal-pro]", r"ativar (o )?(modo )?(pro|demonstracao)|ativar demonstracao pro|explorar tudo|ativar demonstracao|testar pro|experimentar pro|simular pro|liberar demonstracao", r"ativar demonstracao|explorar tudo|ativar modo pro"),
            ]
        attempts += [
            ("[data-qa-modal-pro]", r"continuar explorando|agora nao|fechar", r"continuar explorando"),
        ]
        # tenta ativar dentro do modal atual
        if modal.get("found"):
            for pat, pref in [(r"ativar (o )?(modo )?(pro|demonstracao)|ativar demonstracao pro|explorar tudo|ativar demonstracao|testar pro|experimentar pro|simular pro|liberar demonstracao", r"ativar demonstracao|explorar tudo|ativar modo pro")]:
                res = click_text(page, pat, root_sel="[data-qa-modal-pro]", prefer=pref, required=False)
                if res is not None:
                    activated_now = True
                    act_name = res.get("name", "")
                    break
            if not activated_now:
                click_text(page, r"continuar explorando|agora nao|fechar", root_sel="[data-qa-modal-pro]", prefer=r"continuar explorando", required=False)
                page.wait_for_timeout(500)
        if not activated_now:
            # modal fechado: procura botão de ativar demo na página
            for pat, pref in [
                (r"ativar (modo |demonstracao )?pro|modo pro de demonstracao|ativar demonstracao|testar pro|experimentar pro|simular pro|liberar demonstracao", r"ativar"),
            ]:
                res = click_text(page, pat, prefer=pref, required=False)
                if res is not None:
                    activated_now = True
                    act_name = res.get("name", "")
                    break
            if not activated_now:
                # reabre o modal Pro e procura a opção de demonstração
                modal2, _ = open_pro_modal(page)
                if modal2.get("found"):
                    for pat in [r"ativar (modo |demonstracao )?pro|modo pro de demonstracao|ativar demonstracao|explorar tudo|testar pro|experimentar pro|simular pro|liberar demonstracao"]:
                        res = click_text(page, pat, root_sel="[data-qa-modal-pro]", prefer=r"ativar demonstracao|explorar tudo", required=False)
                        if res is not None:
                            activated_now = True
                            act_name = res.get("name", "")
                            break
        if activated_now:
            page.wait_for_timeout(900)
        shot_ev(page, "10-pro-ativo-1440.png")
        txt = page_text(page)
        active_visible = bool(rx(r"modo pro( de demonstracao)? (ativo|ativado)|pro ativo|voce e pro|plano pro ativ|desativar (modo )?pro|desativar (a )?demonstracao pro|modo pro de demonstracao|pro de demonstracao ativo", txt))
        snap = storage_snapshot(page)
        pro_flag = False
        for k, v in snap.items():
            kl = fold(k)
            if kl.endswith(".pro") or kl.endswith("pro") and "moneyradar" in kl or "pro" == kl.split(".")[-1]:
                if str(v).strip().lower() in ("1", "true", '"1"', "on"):
                    pro_flag = True
        S.flow["pro_activated"] = bool(activated_now or pro_flag)
        S.flow["pro_active_visible"] = active_visible
        S.flow["pro_flag_storage"] = pro_flag
        S.flow["pro_act_name"] = act_name
        R.note(f"ativação: clicou='{act_name}'; indicador visível={active_visible}; flag local={pro_flag}; chaves com pro={[k for k in snap if fold(k).endswith('pro') or '.pro' in fold(k)]}")
        R.check(activated_now or pro_flag, "não foi encontrado botão 'Ativar demonstração Pro' no modal/página")
        R.check(active_visible or pro_flag, "modo Pro demonstrativo não ficou evidente (sem indicador visível nem flag local)")
        R.check(pro_flag, "flag local do modo Pro não foi gravada no localStorage")
        close_any_modal(page)
        page.wait_for_timeout(400)
        scroll_page(page, 0)
    R.run("PRO-04", t_pro04)


# ---------------------------------------------------------------------------
# Persistência do plano (P-01..P-03) e exportação (M-09)
# ---------------------------------------------------------------------------
def plan_progress(page) -> dict[str, Any]:
    try:
        return page.evaluate(r"""
        () => {
          const p = document.querySelector("[data-qa-plan]");
          if (!p) return {};
          const bar = p.querySelector("[role='progressbar'], progress");
          const nums = ((p.innerText || "").match(/\d+\s*(de|\/)\s*\d+|\d+\s*%/g) || []).slice(0, 5);
          const styleBar = p.querySelector("[class*='progress'], [class*='bar']");
          let fill = null;
          if (styleBar) { const f = styleBar.querySelector("[style*='width'], [class*='fill']"); if (f) fill = f.getAttribute("style") || f.className || null; }
          return { nums, ariaNow: bar ? (bar.getAttribute("aria-valuenow") || bar.getAttribute("value") || null) : null, fill };
        }
        """) or {}
    except Exception:
        return {}


def _ensure_plan_visible(page) -> None:
    scroll_page(page, "bottom")
    page.wait_for_timeout(350)


def phase_plan(page, ctx) -> None:
    S.flow["reload_restore"] = {}
    S.flow["plan_result"] = {}

    # P-01 -------------------------------------------------------------
    def t_p01():
        _ensure_plan_visible(page)
        plan = tag_plan(page)
        if not plan.get("found"):
            scroll_page(page, int(page.evaluate("() => document.documentElement.scrollHeight") * 0.72))
            page.wait_for_timeout(350)
            plan = tag_plan(page)
        R.check(plan.get("found"), "seção 'Seu plano de 30 dias' com checkboxes não encontrada")
        count = int(plan.get("count", 0))
        expected_n = len(S.demo_report.get("plan", [])) if (S.api_mode == "demo" and S.demo_report) else None
        R.check(6 <= count <= 8, f"plano com {count} checkbox(es) (esperado 6 a 8 tarefas)")
        if expected_n:
            R.check(count == expected_n, f"plano tem {count} tarefas, mas o relatório demo tem {expected_n}")
        boxes = plan.get("boxes", [])
        unnamed = [b for b in boxes if not (b.get("label") or "").strip()]
        R.check(not unnamed, f"{len(unnamed)} checkbox(es) do plano sem nome acessível")
        disabled = [b for b in boxes if b.get("disabled")]
        R.check(not disabled, f"{len(disabled)} checkbox(es) do plano desabilitados (bloqueio Pro não liberado?)")
        R.note(f"plano: {count} tarefas; nomes: {[b.get('label', '')[:42] for b in boxes[:3]]}")
        before = [b.get("checked") for b in boxes]
        prog_before = plan_progress(page)
        for idx in (0, 1):
            ok = toggle_plan_check(page, idx)
            R.check(ok, f"não foi possível marcar a tarefa {idx + 1} do plano")
        page.wait_for_timeout(450)
        _ensure_plan_visible(page)
        mid = read_plan(page)
        mid_states = [b.get("checked") for b in mid.get("boxes", [])]
        S.flow["plan_result"]["toggled"] = mid_states[:2]
        S.flow["plan_result"]["before"] = before[:2]
        prog_mid = plan_progress(page)
        R.check(len(mid_states) >= 2 and mid_states[0] is True and mid_states[1] is True,
                f"tarefas 1 e 2 não ficaram marcadas (estados: {mid_states[:4]})")
        prog_changed = bool(
            (prog_before.get("nums") != prog_mid.get("nums")) or
            (prog_before.get("ariaNow") != prog_mid.get("ariaNow") and prog_mid.get("ariaNow") is not None) or
            (prog_before.get("fill") != prog_mid.get("fill") and prog_mid.get("fill") is not None)
        )
        S.flow["plan_result"]["progress_before"] = prog_before
        S.flow["plan_result"]["progress_mid"] = prog_mid
        R.note(f"progresso antes={prog_before}; depois={prog_mid}")
        R.check(prog_changed, f"marcar 2 tarefas não alterou o indicador de progresso do plano (antes={prog_before}, depois={prog_mid})")
        shot(page, "07-plano-1440.png")
        if R.current is not None and ev_path("07-plano-1440.png"):
            R.current.evidence.append(ev_path("07-plano-1440.png") or "")
        try:
            page.locator("[data-qa-plan]").first.screenshot(path=str(SHOTS_DIR / "07b-plano-secao.png"), timeout=9000)
            if ev_path("07b-plano-secao.png"):
                R.current.evidence.append(ev_path("07b-plano-secao.png") or "")
        except Exception:
            pass
        shot_ev(page, "07-plano-1440.png")
        # Recarrega e verifica restauração + persistência
        page.reload(wait_until="domcontentloaded", timeout=30000)
        restored_ready = wait_ready(page, 15000)
        page.wait_for_timeout(350)
        st_auto, info_auto, _ = wait_for_map(page, 16000) if restored_ready else ("not_ready", {}, 0)
        via_click = False
        st_final = st_auto
        if st_auto != "ready":
            cont = click_text(page, r"continuar de onde parei|abrir (meu )?(ultimo )?mapa|continuar (meu )?mapa|retomar mapa|voltar ao meu mapa", required=False)
            if cont is not None:
                via_click = True
                page.wait_for_timeout(650)
                st_final, info_final, _ = wait_for_map(page, 12000)
        S.flow["reload_restore"] = {"auto": st_auto == "ready", "status_final": st_final, "via_click": via_click, "ready": restored_ready}
        R.check(st_final == "ready", f"após reload o mapa não foi restaurado (status={st_auto}, via_click={via_click})")
        if via_click:
            R.note("restauração exigiu clicar em 'Continuar de onde parei' (P-02 avalia restauração automática)")
        _ensure_plan_visible(page)
        after = read_plan(page)
        after_boxes = after.get("boxes", [])
        R.check(len(after_boxes) >= 2, "plano não encontrado após recarregar o mapa")
        states = [b.get("checked") for b in after_boxes]
        S.flow["plan_result"]["after_reload"] = states[:4]
        R.note(f"estados do plano após reload: primeiros 4 = {states[:4]}")
        R.check(states[0] is True and states[1] is True, f"estado das tarefas 1 e 2 não persistiu após reload (estados: {states[:4]})")
        # Pro persiste após reload?
        if S.flow.get("pro_activated"):
            snap = storage_snapshot(page)
            pro_still = any((fold(k).endswith(".pro") or ".pro" in fold(k)) and str(v).strip().lower() in ("1", "true") for k, v in snap.items())
            active_still = has_text(page, r"modo pro( de demonstracao)? (ativo|ativado)|pro ativo|voce e pro|desativar (modo )?pro|pro de demonstracao")
            S.flow["pro_after_reload"] = {"flag": pro_still, "visible": active_still}
            R.note(f"após reload: flag Pro local={pro_still}; indicador Pro visível={active_still}")
    R.run("P-01", t_p01, steps=["Rolar até 'Seu plano de 30 dias'", "Marcar as duas primeiras tarefas", "Recarregar a página (F5)", "Verificar se o mapa voltou e as tarefas seguem marcadas"])

    # P-02 -------------------------------------------------------------
    def t_p02():
        rr = S.flow.get("reload_restore") or {}
        R.check("auto" in rr, "não foi possível observar o reload (depende de P-01)")
        R.check(rr.get("auto") is True, f"restauração automática falhou: após reload o mapa não abriu sozinho (status={rr.get('status_final')}, precisou clique={rr.get('via_click')})")
        R.note("após reload o último mapa abriu automaticamente, sem clique")
    R.run("P-02", t_p02, steps=["Gerar mapa e recarregar a página", "Aguardar sem clicar: o mapa salvo deve abrir sozinho"])

    # Ajusta PRO-04 com persistência após reload
    pro_after = S.flow.get("pro_after_reload")
    if S.flow.get("pro_activated") and pro_after is not None and R.is_pass("PRO-04"):
        if not (pro_after.get("flag") or pro_after.get("visible")):
            res = R.results["PRO-04"]
            res.status = "FAIL"
            res.blocked = False
            res.error = "modo Pro demonstrativo não persistiu após reload"
            res.details.append("após reload: flag local e indicador visível ausentes")
        else:
            R.results["PRO-04"].details.append(f"persistiu após reload (flag={pro_after.get('flag')}, visível={pro_after.get('visible')})")
    elif S.flow.get("pro_activated") and pro_after is not None and R.results["PRO-04"].status == "PASS":
        pass

    # P-03 -------------------------------------------------------------
    def t_p03():
        R.check(S.flow.get("map_ready") and (S.flow.get("reload_restore") or {}).get("status_final") == "ready",
                "mapa não está disponível após reload para concluir o plano")
        _ensure_plan_visible(page)
        cur = read_plan(page)
        boxes = cur.get("boxes", [])
        R.check(len(boxes) >= 6, f"plano sem tarefas para concluir ({len(boxes)})")
        for b in boxes:
            if not b.get("checked"):
                toggle_plan_check(page, int(b["i"]))
                page.wait_for_timeout(120)
        page.wait_for_timeout(650)
        _ensure_plan_visible(page)
        fin = read_plan(page)
        fin_states = [b.get("checked") for b in fin.get("boxes", [])]
        R.check(all(fin_states) and len(fin_states) >= 6, f"nem todas as tarefas ficaram marcadas: {fin_states}")
        txt = page_text(page)
        prog = plan_progress(page)
        celebrate = bool(rx(r"plano concluido|voce concluiu|concluiu (o|seu) plano|parabens|100%|8 de 8|8/8|todas as tarefas|mandou bem|tudo pronto|comemor|celebrad|objetivo (esta )?mais perto|plano completo", txt))
        R.note(f"progresso final={prog}; comemoração detectada={celebrate}")
        shot(page, "07c-plano-concluido-1440.png")
        if R.current is not None and ev_path("07c-plano-concluido-1440.png"):
            R.current.evidence.append(ev_path("07c-plano-concluido-1440.png") or "")
        R.check(celebrate, "concluir todas as tarefas não exibiu indicador de 100% nem mensagem discreta de conclusão")
        # persiste após novo reload
        page.reload(wait_until="domcontentloaded", timeout=30000)
        ok_ready = wait_ready(page, 15000)
        if ok_ready:
            st, _, _ = wait_for_map(page, 14000)
            if st != "ready":
                cont = click_text(page, r"continuar de onde parei|abrir (meu )?(ultimo )?mapa|continuar (meu )?mapa", required=False)
                if cont is not None:
                    page.wait_for_timeout(600)
                    st, _, _ = wait_for_map(page, 11000)
            R.check(st == "ready", "mapa não restaurou no segundo reload")
            _ensure_plan_visible(page)
            fin2 = [b.get("checked") for b in read_plan(page).get("boxes", [])]
            R.check(all(fin2) and len(fin2) >= 6, f"conclusão do plano não persistiu após novo reload: {fin2}")
            R.note("conclusão do plano persistiu após novo reload")
        else:
            raise CheckFail("landing não montou no segundo reload")
    R.run("P-03", t_p03, steps=["Marcar todas as tarefas do plano de 30 dias", "Verificar progresso 100% e mensagem de conclusão", "Recarregar e conferir que todas seguem marcadas"])
    try:
        S.storage_state = ctx.storage_state()
    except Exception as exc:
        S.notes.append(f"storage_state pós-plano indisponível: {exc}")


def phase_export(page) -> None:
    def t_m09():
        probs: list[str] = []
        details: list[str] = []
        # garante mapa carregado e sem modal
        close_any_modal(page)
        if not S.flow.get("reload_restore"):
            pass
        url_before = page.url
        # Copiar resumo
        copy_res = None
        for pat, pref in [(r"copiar resumo|copiar texto|copiar plano|copiar link|compartilhar resumo|compartilhar", r"copiar resumo|resumo|compartilhar"), (r"copiar", r"copiar")]:
            copy_res = click_text(page, pat, prefer=pref, required=False)
            if copy_res is not None:
                break
        copied = ""
        if copy_res is None:
            probs.append("botão 'Copiar resumo' não encontrado")
        else:
            page.wait_for_timeout(750)
            try:
                copied = page.evaluate("() => window.__qaCopied || ''") or ""
            except Exception:
                copied = ""
            if not copied:
                try:
                    copied = page.evaluate("() => navigator.clipboard.readText()") or ""
                except Exception:
                    copied = ""
            if len(copied.strip()) < 25:
                probs.append(f"copiar resumo não gravou texto útil na área de transferência (len={len(copied)})")
            elif not rx(r"quitar|objetivo|money radar|mapa|plano|resumo", copied):
                probs.append("texto copiado não contém objetivo/resumo reconhecível")
            elif rx(r"salario cai todo dia 5|limite do cartao quando aperta", copied):
                probs.append("texto copiado inclui anotações pessoais sensíveis do raio-x")
            else:
                details.append(f"copiar resumo: {len(copied)} caracteres via '{copy_res.get('name')}'")
            if page.url != url_before:
                probs.append(f"URL mudou ao copiar resumo: {url_before} -> {page.url}")
            S.flow["copied_summary"] = copied[:400]
        # Exportar PDF / imprimir
        page.evaluate("() => { window.__printed = 0; window.print = () => { window.__printed = (window.__printed || 0) + 1; }; }")
        export_res = None
        for pat, pref in [(r"exportar( pdf| resumo| mapa)?|baixar pdf|salvar( como)? pdf|gerar pdf|imprimir", r"exportar|pdf|imprimir"), (r"exportar", r"exportar"), (r"baixar pdf|salvar pdf|imprimir|gerar pdf", r"pdf|imprimir")]:
            export_res = click_text(page, pat, prefer=pref, required=False)
            if export_res is not None:
                break
        printed = 0
        if export_res is None:
            probs.append("botão de exportar/PDF/imprimir não encontrado")
        else:
            page.wait_for_timeout(900)
            try:
                printed = int(page.evaluate("() => window.__printed || 0") or 0)
            except Exception:
                printed = 0
            if printed == 0:
                # pode ser um menu que abre opções de PDF
                for pat, pref in [(r"baixar pdf|salvar pdf|imprimir|gerar pdf|pdf", r"pdf|imprimir")]:
                    res2 = click_text(page, pat, prefer=pref, required=False)
                    if res2 is not None:
                        page.wait_for_timeout(900)
                        printed = int(page.evaluate("() => window.__printed || 0") or 0)
                        if printed:
                            details.append(f"exportação em duas etapas: '{export_res.get('name')}' -> '{res2.get('name')}'")
                            break
        if export_res is not None and printed > 0:
            details.append(f"window.print() chamado {printed}x via '{export_res.get('name')}'")
        elif export_res is not None and not printed:
            probs.append(f"clicar em '{export_res.get('name')}' não acionou window.print()/PDF")
        shot_ev(page, "11-exportar-copiar.png")
        for d in details:
            R.note(d)
        R.check(not probs, "; ".join(probs))
    R.run("M-09", t_m09, steps=["Com o mapa salvo e Pro ativo, clicar em 'Copiar resumo'", "Conferir texto copiado e URL inalterada", "Clicar em exportar/PDF e verificar chamada a window.print()"])


# ---------------------------------------------------------------------------
# Calibragem fina: lista/painel conforme o workspace real
# ---------------------------------------------------------------------------
def phase_list_panel(page) -> None:
    scroll_page(page, 0)
    page.wait_for_timeout(350)
    routes = S.demo_report.get("routes", []) if (S.api_mode == "demo" and S.demo_report) else []
    by_id = {r.get("id"): r for r in routes}
    best_route = by_id.get("best")
    worst_route = by_id.get("worst")
    balanced_route = by_id.get("balanced")

    # ---------------- M-04: escolher rota no grafo (legenda) -> painel ----------------
    m04_ev: list[str] = []
    m04_ok = False
    m04_error = ""
    details_m04: list[str] = []
    panel: dict[str, Any] = {"found": False}
    sel = None
    for pat, pref in [
        (r"ver melhor caminho", r"ver melhor caminho"),
        (r"melhor caminho|melhor 90|^melhor\b", r"melhor"),
        (r"ver (rota|detalhes)|abrir detalhes", r"ver"),
    ]:
        sel = click_text(page, pat, prefer=pref, required=False)
        if sel is not None:
            break
    if sel is None:
        m04_error = "não foi encontrado controle acessível para selecionar a rota 'Melhor caminho' (chips da legenda)"
    else:
        page.wait_for_timeout(900)
        panel = tag_panel(page, best_route)
        if not panel.get("found"):
            # tenta o chip específico da legenda
            chip = page.locator("[data-action='select-route'][data-route='best']").first
            if chip.count() > 0 and chip.is_visible():
                chip.click()
                page.wait_for_timeout(900)
                panel = tag_panel(page, best_route)
    if sel is not None and not panel.get("found"):
        m04_error = f"clicar em '{sel.get('name')}' não abriu o painel lateral da rota"
    if panel.get("found"):
        pbuttons = page.evaluate("() => { const p = document.querySelector('[data-qa-panel]'); return p ? p.querySelectorAll('button, a[href], [role=button]').length : 0; }") or 0
        missing, meta = _route_field_problems(panel.get("text", ""), best_route)
        if missing == ["ações"] and pbuttons > 0:
            missing = []
            meta["action_keyword"] = True
        if missing:
            m04_error = "painel da rota incompleto; ausente: " + ", ".join(missing)
            details_m04.append(m04_error)
        else:
            m04_ok = True
            details_m04.append(f"painel aberto por '{sel.get('name')}' ({panel.get('w')}x{panel.get('h')} px; {len(panel.get('text', ''))} chars)")
            details_m04.append(f"campos verificados: título, qualidade, pontuação, resumo, resultado, etapas ({meta.get('step_hits', '?')}/3), riscos e ações; botões no painel={pbuttons}")
        shot(page, "05-painel-rota-1440.png")
        if ev_path("05-painel-rota-1440.png"):
            m04_ev.append(ev_path("05-painel-rota-1440.png") or "")
        try:
            page.locator("[data-qa-panel]").first.screenshot(path=str(SHOTS_DIR / "05b-painel-elemento.png"), timeout=8000)
            if ev_path("05b-painel-elemento.png"):
                m04_ev.append(ev_path("05b-painel-elemento.png") or "")
        except Exception:
            pass
    else:
        details_m04.append(m04_error)
    R.set("M-04", m04_ok, details=details_m04, evidence=m04_ev, error=m04_error,
          steps=["Abrir o mapa gerado no desktop (1440)", "Clicar no chip/rota 'Melhor caminho'", "Conferir painel lateral com título, qualidade, pontuação, resumo, resultado, etapas, riscos e ações"])

    # ---------------- M-05: alternar melhor <-> pior no painel ----------------
    m05_ev: list[str] = []
    m05_ok = False
    m05_error = ""
    details_m05: list[str] = []
    if not panel.get("found"):
        m05_error = "pré-requisito: painel da rota não abriu (ver M-04)"
        details_m05.append(m05_error)
    else:
        best_txt = panel.get("text", "") or ""
        toggle = click_text(page, r"ver pior caminho|pior caminho|pular para (o )?pior|comparar com (o )?pior", root_sel="[data-qa-panel]", prefer=r"pior caminho", required=False)
        if toggle is None:
            m05_error = "botão 'Ver pior caminho' não encontrado dentro do painel"
            details_m05.append(m05_error)
        else:
            page.wait_for_timeout(950)
            worst_panel = tag_panel(page, worst_route)
            shot(page, "05c-painel-pior.png")
            if ev_path("05c-painel-pior.png"):
                m05_ev.append(ev_path("05c-painel-pior.png") or "")
            if not worst_panel.get("found"):
                m05_error = f"após clicar em '{toggle.get('name')}' o painel não exibiu o pior caminho"
                details_m05.append(m05_error)
            else:
                wtxt = worst_panel.get("text", "")
                wfold = fold(wtxt)
                missing_w: list[str] = []
                if worst_route:
                    if fold(worst_route.get("title", "")) not in wfold:
                        missing_w.append(f"título '{worst_route.get('title')}'")
                    if fold(worst_route.get("outcome", "")) not in wfold and str(worst_route.get("score", "")) not in wtxt:
                        missing_w.append("resultado/pontuação do pior caminho")
                if fold(wtxt) == fold(best_txt):
                    missing_w.append("conteúdo não mudou em relação ao melhor caminho")
                if missing_w:
                    m05_error = "alternância para pior caminho falhou: " + ", ".join(missing_w)
                    details_m05.append(m05_error)
                else:
                    details_m05.append(f"clique em '{toggle.get('name')}' abriu '{worst_route.get('title') if worst_route else 'Pior caminho'}' com pontuação {worst_route.get('score') if worst_route else '?'}")
                    back = click_text(page, r"ver melhor caminho|melhor caminho|pular para (o )?melhor|voltar para (o )?melhor", root_sel="[data-qa-panel]", prefer=r"melhor caminho", required=False)
                    if back is None:
                        m05_error = "botão 'Ver melhor caminho' não encontrado no painel após alternar para o pior"
                        details_m05.append(m05_error)
                    else:
                        page.wait_for_timeout(950)
                        back_panel = tag_panel(page, best_route)
                        btxt = back_panel.get("text", "") if back_panel.get("found") else ""
                        back_ok = bool(back_panel.get("found") and (not best_route or fold(best_route.get("title", "")) in fold(btxt)))
                        if back_ok:
                            m05_ok = True
                            details_m05.append(f"clique em '{back.get('name')}' voltou a '{best_route.get('title') if best_route else 'Melhor caminho'}'")
                        else:
                            m05_error = "alternar de volta para o melhor caminho não restaurou o painel"
                            details_m05.append(m05_error)
    R.set("M-05", m05_ok, details=details_m05, evidence=m05_ev, error=m05_error,
          steps=["Com o painel do Melhor caminho aberto", "Clicar em 'Ver pior caminho'", "Conferir título/resultado do pior caminho", "Clicar em 'Ver melhor caminho' e conferir retorno"])

    # ---------------- M-06: modo lista acessível ----------------
    m06_ev: list[str] = []
    m06_missing: list[str] = []
    details_m06: list[str] = []
    close_route_panel(page)
    page.wait_for_timeout(300)
    list_toggle = None
    for pat, pref in [
        (r"^lista$|modo lista|ver (como |em )?lista|visualizar (em )?lista|exibir (como )?lista", r"^lista$"),
        (r"lista acess[íi]vel", r"lista"),
    ]:
        list_toggle = click_text(page, pat, prefer=pref, required=False)
        if list_toggle is not None:
            break
    if list_toggle is None:
        m06_missing.append("botão de visualização em lista não encontrado")
    else:
        page.wait_for_timeout(850)
        list_txt = page_text(page)
        lfold = fold(list_txt)
        shot(page, "06-modo-lista-1440.png")
        if ev_path("06-modo-lista-1440.png"):
            m06_ev.append(ev_path("06-modo-lista-1440.png") or "")
        details_m06.append(f"modo lista ativado por '{list_toggle.get('name')}'")
        if routes:
            for rid, label in (("best", "melhor"), ("balanced", "equilibrado"), ("risky", "arriscado"), ("worst", "pior")):
                r = by_id.get(rid) or {}
                if fold(r.get("title", "")) not in lfold:
                    m06_missing.append(f"rota {label}: título '{r.get('title')}' ausente")
                if label not in lfold:
                    m06_missing.append(f"rota {label}: qualidade ausente")
            step_total = 0
            step_hits = 0
            for r in routes:
                for s in r.get("steps", []) or []:
                    step_total += 1
                    if fold(s.get("title", "")) in lfold:
                        step_hits += 1
            if step_total == 0 or step_hits < step_total:
                m06_missing.append(f"etapas na lista: {step_hits}/{step_total} títulos visíveis")
            details_m06.append(f"conteúdo da lista: títulos/qualidades das 4 rotas; etapas {step_hits}/{step_total}")
            # botão de voltar ao grafo por rota deve existir para cada rota
            btns = page.locator("#stage-list [data-action='show-in-graph']").count()
            if btns < 4:
                m06_missing.append(f"botões 'Ver este caminho no grafo' na lista: {btns}/4")
        else:
            for label, pat in (("melhor", r"melhor"), ("equilibrado", r"equilibrad"), ("arriscado", r"arriscad"), ("pior", r"pior")):
                if not rx(pat, list_txt):
                    m06_missing.append(f"qualidade {label} na lista")
        # teclado: foca botão da rota equilibrada e pressiona Enter
        kb_ok = False
        kb_note = ""
        kb_route = balanced_route or by_id.get("risky") or best_route
        kb_loc = None
        if kb_route:
            cand = page.locator(f"#stage-list [data-action='show-in-graph'][data-route='{kb_route.get('id')}']").first
            if cand.count() > 0:
                kb_loc = cand
            else:
                fallback = page.locator("#stage-list [data-action='show-in-graph']").first
                if fallback.count() > 0:
                    kb_loc = fallback
                    kb_route = best_route
        if kb_loc is not None:
            try:
                kb_loc.scroll_into_view_if_needed(timeout=2500)
                kb_loc.focus()
                page.wait_for_timeout(120)
                page.keyboard.press("Enter")
                page.wait_for_timeout(950)
            except Exception as exc:
                kb_note = f"erro ao acionar teclado na lista: {str(exc).splitlines()[0]}"
            kb_panel = tag_panel(page, kb_route)
            graph_after = tag_graph(page, "data-qa-graph", 8000)
            kb_ok = bool(kb_panel.get("found") and graph_after.get("found") and kb_route and fold(kb_route.get("title", "")) in fold(kb_panel.get("text", "")))
            kb_note = kb_note or (f"Enter em 'Ver este caminho no grafo' ({kb_route.get('id') if kb_route else '?'}) abriu o painel e voltou ao grafo" if kb_ok else f"Enter no item da lista não abriu o painel da rota nem voltou ao grafo (painel={kb_panel.get('found')}, grafo={graph_after.get('found')})")
            if kb_ok:
                shot(page, "06b-lista-teclado-painel.png")
                if ev_path("06b-lista-teclado-painel.png"):
                    m06_ev.append(ev_path("06b-lista-teclado-painel.png") or "")
        else:
            kb_note = "botão 'Ver este caminho no grafo' não encontrado na lista"
        details_m06.append(kb_note)
        if not kb_ok:
            m06_missing.append(kb_note)
        S.flow["list_keyboard_ok"] = kb_ok
        S.flow["list_keyboard_note"] = kb_note
        # se o teclado não voltou ao grafo, tenta o botão "Grafo"
        if not tag_graph(page, "data-qa-graph", 8000).get("found"):
            gbtn = click_text(page, r"^grafo$|modo grafo|ver grafo|visualizar grafo", prefer=r"^grafo$", required=False)
            page.wait_for_timeout(800)
            if gbtn is not None:
                details_m06.append(f"retorno ao grafo pelo botão '{gbtn.get('name')}'")
        graph_restored = bool(tag_graph(page, "data-qa-graph", 8000).get("found"))
        if not graph_restored:
            m06_missing.append("não foi possível voltar ao modo grafo após a lista")
        details_m06.append(f"grafo restaurado={graph_restored}")
    S.flow.setdefault("list_keyboard_ok", False)
    close_route_panel(page)
    m06_ok = not m06_missing
    R.set("M-06", m06_ok, details=details_m06 + (m06_missing[:6] if m06_missing else []), evidence=m06_ev,
          error=("modo lista: " + "; ".join(m06_missing)) if m06_missing else "",
          steps=["No mapa, clicar em 'Lista'", "Conferir as 4 rotas, qualidades e as 12 etapas", "Focar 'Ver este caminho no grafo' de uma rota e pressionar Enter", "Conferir que o painel abre e o grafo volta"])
    try:
        scroll_page(page, 0)
    except Exception:
        pass


# ---------------------------------------------------------------------------
# Meus mapas (P-04), Reavaliar (M-10), Excluir (P-05), Erro/retry (W-05)
# ---------------------------------------------------------------------------
def goto_hash(page, hash_part: str) -> None:
    page.goto(S.base_url.rstrip("/") + "/" + hash_part.lstrip("/"), wait_until="domcontentloaded", timeout=30000)


def phase_meus_mapas(page) -> None:
    def t_p04():
        close_any_modal(page)
        scroll_page(page, 0)
        page.wait_for_timeout(250)
        click_text(page, r"meus mapas", prefer=r"meus mapas")
        page.wait_for_timeout(750)
        modal = tag_modal(page, "data-qa-modal-maps", require_email=False, hint=r"meus mapas|mapa salvo|mapas salvos|excluir|hist[oó]rico|tarefas conclu")
        R.check(modal.get("found"), "clicar em 'Meus mapas' não abriu modal/lista de mapas")
        mtxt = modal.get("text") or page_text(page, "[data-qa-modal-maps]")
        probs: list[str] = []
        if not rx(r"quitar", mtxt) or not rx(r"8 mil|8\.000", mtxt):
            probs.append("objetivo do mapa salvo")
        if not rx(r"celular|3\.600|3600", mtxt):
            probs.append("cenário do mapa salvo")
        if not rx(r"\d{1,2}\s*(de\s*)?[a-z]{3,}\.?\s*(de\s*)?\d{2,4}|\d{1,2}/\d{1,2}/\d{2,4}|hoje", mtxt):
            probs.append("data do mapa salvo")
        items = page.locator("[data-qa-modal-maps] .map-item, [data-qa-modal-maps] [role='listitem']").count()
        if items < 1:
            probs.append("item de mapa listado")
        open_btn = page.locator("[data-qa-modal-maps] [data-map-open], [data-qa-modal-maps] .map-open").count()
        del_btn = page.locator("[data-qa-modal-maps] [data-map-delete]").count()
        if open_btn < 1:
            probs.append("ação de abrir mapa")
        if del_btn < 1:
            probs.append("ação de excluir mapa")
        shot_ev(page, "08-meus-mapas-1440.png")
        R.check(not probs, "Meus mapas sem: " + ", ".join(probs))
        R.note(f"modal Meus mapas: {items} item(ns); abrir={open_btn}; excluir={del_btn}; texto='{mtxt.strip()[:140]}'")
        # Esc fecha e devolve foco ao gatilho
        page.keyboard.press("Escape")
        page.wait_for_timeout(500)
        still = tag_modal(page, "data-qa-modal-maps", require_email=False, hint=r"meus mapas|mapa salvo|mapas salvos|excluir|hist[oó]rico|tarefas conclu")
        closed = not still.get("found")
        active = page.evaluate("() => { const el = document.activeElement; if (!el) return ''; return (el.innerText || el.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim().slice(0, 90); }") or ""
        S.flow["escape_modal_ok"] = closed
        S.flow["escape_focus_return"] = bool(closed and rx(r"meus mapas", active))
        R.note(f"Esc fechou modal={closed}; foco após Esc='{active[:60]}'")
        R.check(closed, "Escape não fechou o modal de Meus mapas")
        R.check(rx(r"meus mapas", active), f"após fechar com Escape o foco não voltou ao botão 'Meus mapas' (foco em: {active!r})")
        # Reabre e abre o mapa salvo
        click_text(page, r"meus mapas", prefer=r"meus mapas")
        page.wait_for_timeout(700)
        tag_modal(page, "data-qa-modal-maps", require_email=False, hint=r"meus mapas|mapa salvo|mapas salvos|excluir|hist[oó]rico|tarefas conclu")
        open_loc = page.locator("[data-qa-modal-maps] [data-map-open], [data-qa-modal-maps] .map-open").first
        R.check(open_loc.count() > 0, "botão de abrir mapa salvo não encontrado ao reabrir")
        open_loc.click()
        page.wait_for_timeout(1100)
        g = tag_graph(page, "data-qa-graph", 8000)
        R.check(g.get("found"), "clicar em abrir mapa salvo não exibiu o grafo")
        R.note("abrir mapa salvo pelo modal funcionou (grafo visível)")
    R.run("P-04", t_p04, steps=["No mapa, clicar em 'Meus mapas' no cabeçalho", "Conferir objetivo, data, cenário, abrir e excluir", "Pressionar Escape e conferir retorno de foco", "Reabrir e clicar no mapa salvo"])
    try:
        close_any_modal(page)
    except Exception:
        pass


def phase_m10(browser) -> None:
    storage = S.storage_state or S.flow.get("map_storage")

    def t_m10():
        R.check(bool(storage), "estado salvo indisponível para abrir o mapa")
        import copy as _copy
        ctx = new_context(browser, viewport={"width": 1440, "height": 900}, storage_state=_copy.deepcopy(storage))
        pg = new_page(ctx, "m10")
        try:
            goto_hash(pg, "#/mapa")
            R.check(wait_ready(pg, 15000), "mapa não montou no contexto do teste M-10")
            st, _, _ = wait_for_map(pg, 16000)
            R.check(st == "ready", f"mapa não abriu para reavaliar (status={st})")
            scroll_page(pg, "bottom")
            pg.wait_for_timeout(400)
            click_text(pg, r"reavaliar (meu )?mapa|reavaliar|refazer (o )?raio-x", prefer=r"reavaliar")
            pg.wait_for_timeout(950)
            hash_now = pg.evaluate("() => location.hash")
            R.check(hash_now == "#/raio-x", f"clicar em 'Reavaliar meu mapa' não navegou para #/raio-x (hash={hash_now!r})")
            shot_ev(pg, "13-reavaliar-prefilled.png")
            review_txt = page_text(pg)
            title_loc = pg.locator("#f-goalTitle").first
            if title_loc.count() == 0:
                # O app reabre na revisão (passo 6) com os dados preenchidos; valida o resumo e depois abre "Editar objetivo".
                R.check(rx(r"quitar", review_txt) and rx(r"8\.000|8 mil", review_txt), "revisão do wizard não veio preenchida com o objetivo/valor anteriores")
                R.check(rx(r"4\.200|4200", review_txt) and rx(r"3\.600|3600", review_txt), "revisão do wizard não trouxe renda/cenário preenchidos")
                edit = pg.locator("[data-action='goto'][data-goto='1'], button[aria-label='Editar objetivo']").first
                if edit.count() == 0:
                    click_text(pg, r"editar objetivo|editar", prefer=r"editar objetivo", required=True)
                else:
                    edit.scroll_into_view_if_needed(timeout=2000)
                    edit.click()
                pg.wait_for_timeout(600)
                R.note("wizard reabriu no passo 6 (Revisão) com os dados preenchidos; 'Editar objetivo' abriu o passo 1")
            title_loc = pg.locator("#f-goalTitle").first
            amount_loc = pg.locator("#f-goalAmount").first
            R.check(title_loc.count() > 0, "passo 1 do wizard não abriu ao editar o objetivo após 'Reavaliar meu mapa'")
            title_val = title_loc.input_value()
            amount_val = amount_loc.input_value() if amount_loc.count() > 0 else ""
            R.note(f"wizard reaberto: goalTitle={title_val!r}; goalAmount={amount_val!r}; hash={pg.evaluate('() => location.hash')}")
            shot(pg, "13b-reavaliar-editar-objetivo.png")
            if ev_path("13b-reavaliar-editar-objetivo.png") and R.current is not None:
                R.current.evidence.append(ev_path("13b-reavaliar-editar-objetivo.png") or "")
            R.check(rx(r"quitar", title_val), f"campo de objetivo não veio preenchido com os dados anteriores (valor={title_val!r})")
            R.check(rx(r"8\.000|8 mil|8000", amount_val), f"valor-alvo não veio preenchido (valor={amount_val!r})")
        finally:
            try:
                ctx.close()
            except Exception:
                pass
    R.run("M-10", t_m10, steps=["Abrir um mapa salvo com dados preenchidos", "Rolar até o fim e clicar em 'Reavaliar meu mapa'", "Conferir que o wizard reabre preenchido (revisão) e que editar o objetivo mostra os valores anteriores"])


def phase_p05(browser) -> None:
    storage = S.storage_state or S.flow.get("map_storage")

    def t_p05():
        R.check(bool(storage), "estado salvo indisponível para o teste de exclusão")
        import copy as _copy
        ctx = new_context(browser, viewport={"width": 1440, "height": 900}, storage_state=_copy.deepcopy(storage))
        pg = new_page(ctx, "p05")
        try:
            goto_hash(pg, "#/mapa")
            R.check(wait_ready(pg, 15000), "mapa não montou no contexto do teste P-05")
            st, _, _ = wait_for_map(pg, 16000)
            R.check(st == "ready", f"mapa não abriu para excluir (status={st})")
            key, maps_before = find_maps_in_storage(storage_snapshot(pg))
            R.check(len(maps_before) >= 1, f"nenhum mapa salvo em localStorage antes de excluir (chaves: {key})")
            scroll_page(pg, 0)
            click_text(pg, r"meus mapas", prefer=r"meus mapas")
            pg.wait_for_timeout(700)
            modal = tag_modal(pg, "data-qa-modal-maps", require_email=False, hint=r"meus mapas|mapa salvo|mapas salvos|excluir|hist[oó]rico|tarefas conclu")
            R.check(modal.get("found"), "modal Meus mapas não abriu no teste de exclusão")
            del_btn = pg.locator("[data-qa-modal-maps] [data-map-delete]").first
            R.check(del_btn.count() > 0, "botão de excluir mapa não encontrado")
            del_btn.click()
            pg.wait_for_timeout(450)
            confirm = pg.locator("[data-qa-modal-maps] [data-map-delete-confirm]").first
            R.check(confirm.count() > 0, "confirmação de exclusão não apareceu")
            shot(pg, "12-confirmar-exclusao.png")
            confirm.click()
            pg.wait_for_timeout(1000)
            _, maps_after = find_maps_in_storage(storage_snapshot(pg))
            txt = page_text(pg)
            removed_ui = bool(rx(r"ainda nao tem mapas|nenhum mapa|excluido do historico|mapa excluido|mapas salvos neste navegador", txt) or pg.evaluate("() => location.hash === '#/' || location.hash === '' || location.hash === '#'"))
            shot_ev(pg, "12-mapa-excluido.png")
            R.note(f"mapas no localStorage: antes={len(maps_before)}, depois={len(maps_after)}; hash={pg.evaluate('() => location.hash')}; UI atualizada={removed_ui}")
            R.check(len(maps_after) == len(maps_before) - 1, f"excluir não removeu exatamente 1 mapa do localStorage (antes={len(maps_before)}, depois={len(maps_after)})")
            R.check(removed_ui, "após excluir o último mapa a interface não mostrou estado vazio/landing")
        finally:
            try:
                ctx.close()
            except Exception:
                pass
    R.run("P-05", t_p05, steps=["Abrir 'Meus mapas' em um contexto isolado", "Clicar em excluir e confirmar", "Conferir remoção do localStorage e estado vazio/landing"])


def phase_w05(browser) -> None:
    def t_w05():
        ctx = new_context(browser, viewport={"width": 1440, "height": 900})
        pg = new_page(ctx, "w05")
        try:
            goto_base(pg)
            R.check(wait_ready(pg, 15000), "landing não montou no teste W-05")
            open_wizard_by_click(pg)
            pg.wait_for_timeout(500)
            ensure_example_ready(pg)

            def fail_502(route):
                try:
                    route.fulfill(status=502, content_type="application/json", body=json.dumps({"ok": False, "error": "ai_error", "message": "Falha simulada pela QA."}))
                except Exception:
                    pass

            pg.route("**/api/analyze", fail_502)
            install_gen_observer(pg)
            S.expect_analyze_502 = True
            hit = {"n": 0}

            def on_req(req):
                if "/api/analyze" in req.url and req.method == "POST":
                    hit["n"] += 1

            pg.on("request", on_req)
            click_generate(pg)
            error_info: dict[str, Any] | None = None
            start = time.time()
            while time.time() - start < 16:
                info = pg.evaluate(r"""
                () => {
                  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 2 && r.height > 2; };
                  const err = document.querySelector("#gen-error");
                  const retry = document.querySelector("[data-gen='retry']");
                  const view = document.querySelector(".gen-view");
                  const mapCanvas = document.querySelector("#radar-canvas");
                  const header = document.querySelector("#ws-header");
                  return {
                    errorVisible: !!(err && !err.hidden && vis(err)),
                    errorText: err ? (err.innerText || "").replace(/\s+/g, " ").trim().slice(0, 500) : "",
                    retryVisible: !!vis(retry),
                    retryName: retry ? (retry.innerText || "").trim() : "",
                    genView: !!vis(view),
                    mapVisible: !!(mapCanvas && vis(mapCanvas) && header && vis(header))
                  };
                }
                """) or {}
                if info.get("errorVisible") and info.get("retryVisible") and not info.get("mapVisible"):
                    error_info = info
                    break
                pg.wait_for_timeout(200)
            if error_info:
                shot(pg, "w05-erro-api.png")
            pg.wait_for_timeout(350)
            S.expect_analyze_502 = False
            R.note(f"requisições a /api/analyze interceptadas: {hit['n']}; erro visível={bool(error_info)}")
            R.check(hit["n"] >= 1, "o app não chamou POST /api/analyze ao gerar o mapa")
            R.check(error_info is not None, "falha HTTP 502 em /api/analyze não exibiu tela de erro com botão 'Tentar novamente' (sem tela infinita)")
            assert error_info is not None
            R.note(f"mensagem de erro: {error_info.get('errorText', '')[:240]!r}; botão: {error_info.get('retryName')!r}")
            if ev_path("w05-erro-api.png"):
                R.current.evidence.append(ev_path("w05-erro-api.png") or "")  # type: ignore[union-attr]
            pg.unroute("**/api/analyze")
            click_text(pg, r"tentar novamente|tentar de novo|tentar outra vez", prefer=r"tentar novamente")
            st, minfo, elapsed = wait_for_map(pg, 45000)
            R.note(f"após retry: status={st}, tempo={elapsed:.1f}s, bigGraph={minfo.get('bigGraph')}")
            R.check(st == "ready", f"após clicar em 'Tentar novamente' o mapa não abriu (status={st}, {elapsed:.1f}s)")
            shot_ev(pg, "11b-w05-apos-retry.png")
        finally:
            S.expect_analyze_502 = False
            try:
                ctx.close()
            except Exception:
                pass
    R.run("W-05", t_w05, steps=["Abrir o wizard e usar o exemplo completo até a revisão", "Interceptar POST /api/analyze com HTTP 502", "Clicar em 'Gerar meu mapa com IA'", "Conferir mensagem de erro e botão 'Tentar novamente'", "Liberar a rota e clicar em 'Tentar novamente' até o mapa abrir"])


PENDING_SUITE = set()  # cobertura completa nesta rodada (ajustada ao app real)


def scan_identity_terms(page) -> dict[str, Any]:
    try:
        return page.evaluate(r"""
        () => {
          const rx = /nexora|openllm|vehicle-app|vehicle-graph|vehicle-ui|route-steps|planner\.ts|planner-|topics\.ts|nx-loader/ig;
          const sources = {
            html: document.documentElement.outerHTML || "",
            title: document.title || "",
            metas: Array.from(document.querySelectorAll("meta")).map((m) => (m.getAttribute("content") || "") + " " + (m.getAttribute("name") || "")).join(" "),
            icons: Array.from(document.querySelectorAll("link[rel*='icon']")).map((l) => l.getAttribute("href") || "").join(" "),
            resources: performance.getEntriesByType("resource").map((r) => r.name).join(" "),
            body: (document.body && document.body.innerText) || "",
            url: location.href
          };
          const hits = [];
          for (const [name, value] of Object.entries(sources)) {
            const found = String(value).match(rx);
            if (found) {
              const uniq = Array.from(new Set(found.map((s) => s.toLowerCase())));
              const idx = String(value).toLowerCase().search(rx);
              hits.push({ source: name, terms: uniq, sample: String(value).slice(Math.max(0, idx - 30), idx + 60).replace(/\s+/g, " ") });
            }
          }
          return { hits, title: document.title || "", url: location.href };
        }
        """) or {"hits": []}
    except Exception as exc:
        return {"hits": [], "error": str(exc)}


def finalize_collected() -> None:
    # T-04 — console e rede
    if S.app_ready:
        errs: list[str] = []
        for e in S.console_errors:
            errs.append(f"{e.get('kind')} [{e.get('test', '-')}/{e.get('label', '')}] {str(e.get('text') or e.get('url') or '')[:200]} {('(' + e.get('failure', '') + ')') if e.get('failure') else ''}")
        for e in S.http_errors:
            errs.append(f"HTTP {e.get('status')} [{e.get('test', '-')}/{e.get('label', '')}] {e.get('url', '')[:200]}")
        details = errs[:14] if errs else [f"0 erros de console/página/rede inesperados; eventos esperados ignorados: console={len(S.expected_console)}, http={len(S.expected_http)}"]
        R.set("T-04", not errs, details=details, error=f"{len(errs)} erro(s)/falha(s) inesperada(s) no console ou rede")

    # A-01 — estrutura semântica
    st = S.audit.get("landing_structure")
    if st:
        problems: list[str] = []
        lang = st.get("lang", "")
        if fold(lang) not in ("pt-br", "pt_br"):
            problems.append(f"lang={lang!r}")
        h1s = st.get("h1s", [])
        if len(h1s) != 1:
            problems.append(f"{len(h1s)} h1 visível(is) na landing (esperado 1)")
        lm = st.get("landmarks", {})
        for key in ("header", "main", "footer"):
            if int(lm.get(key, 0)) < 1:
                problems.append(f"landmark <{key}> ausente")
        if S.images_without_alt:
            problems.append(f"imagens sem alt: {S.images_without_alt[:5]}")
        if S.unnamed_interactive:
            sample = "; ".join(f"{u.get('context')}:<{u.get('tag')} .{u.get('cls', '')[:24]}>" for u in S.unnamed_interactive[:6])
            problems.append(f"{len(S.unnamed_interactive)} botão(ões)/link(s) sem nome acessível ({sample})")
        details = problems or [f"lang={lang}; h1='{h1s[0][:60]}'; landmarks={lm}; imagens com alt; {len(S.unnamed_interactive)} interativos sem nome"]
        R.set("A-01", not problems, details=details, error="; ".join(problems))

    # A-02 — controles rotulados
    contexts = {str(c.get("context", "")) for c in S.controls_seen}
    has_form_audit = any(c.startswith("wizard") or c == "modal-pro" for c in contexts)
    if has_form_audit or S.unlabeled_controls:
        problems = []
        for u in S.unlabeled_controls[:12]:
            problems.append(f"[{u.get('context')}] {u.get('tag')}[name={u.get('name') or u.get('id') or u.get('type')}] sem label/aria-label (placeholder={u.get('placeholder')!r})")
        if "modal-pro" in contexts:
            if S.flow.get("invalid_email_announced") is False:
                problems.append("erro de e-mail inválido não foi anunciado (sem role=alert/aria-live/aria-invalid)")
        contexts_txt = ", ".join(sorted(contexts))[:240]
        details = problems[:12] if problems else [f"controles auditados em: {contexts_txt}; nenhum sem rótulo; erro inválido anunciável={S.flow.get('invalid_email_announced', 'n/d')}"]
        R.set("A-02", not problems, details=details, error="; ".join(problems[:6]) or f"{len(S.unlabeled_controls)} controle(s) sem rótulo")
    else:
        R.set("A-02", False, blocked=True, error="formulários não auditados (wizard/modal não executados)")

    # A-03 — foco visível
    focus = S.audit.get("focus")
    if focus:
        samples = focus.get("samples", [])
        failures = focus.get("failures", [])
        valid = int(focus.get("valid", 0))
        problems = []
        if len(samples) < 8:
            problems.append(f"apenas {len(samples)} elementos focáveis alcançados com Tab (mínimo 8)")
        if valid < 8:
            problems.append(f"apenas {valid} elementos com indicador de foco visível (mínimo 8)")
        for f in failures[:8]:
            problems.append(f"sem foco visível em <{f.get('tag')}> '{str(f.get('name', ''))[:42]}' (outline={f.get('outlineStyle')} {f.get('outlineWidth')}px, shadow={str(f.get('boxShadow'))[:40]})")
        details = problems or [f"{valid} elementos focados via Tab com outline/box-shadow visível: " + ", ".join(str(s.get('name', ''))[:24] for s in samples[:8])]
        R.set("A-03", not problems, details=details, error="; ".join(problems[:5]))
    else:
        R.set("A-03", False, blocked=True, error="foco por teclado não auditado")

    # A-05 — contraste
    ca = S.audit.get("contrast_landing")
    cm = S.audit.get("contrast_map")
    if ca or cm:
        all_fail: list[dict[str, Any]] = []
        checked = 0
        skipped = 0
        for c in (ca, cm):
            if not c:
                continue
            all_fail += c.get("failures", []) or []
            checked += int(c.get("checked", 0) or 0)
            skipped += int(c.get("skipped", 0) or 0)
        all_fail.sort(key=lambda x: x.get("ratio", 99))
        problems = []
        if checked == 0:
            problems.append("nenhum texto com fundo sólido resolvível para medir contraste")
        for f in all_fail[:10]:
            problems.append(f"contraste {f.get('ratio')}:1 (<{f.get('need')}:1) <{f.get('tag')} .{str(f.get('cls', ''))[:24]}> '{str(f.get('text', ''))[:42]}' cor={f.get('fg')} fundo={f.get('bg')} {f.get('size')}px/{f.get('weight')}")
        details = problems[:12] if problems else [f"{checked} elementos de texto medidos (landing+mapa); 0 falhas; {skipped} ignorados por gradiente/imagem/transparência (revisão manual nos prints)"]
        R.set("A-05", not problems, details=details, error=f"{len(all_fail)} falha(s) de contraste AA; pior={all_fail[0]['ratio'] if all_fail else 'n/d'}:1")
    else:
        R.set("A-05", False, blocked=True, error="contraste não auditado")

    # S-01 — identidade limpa
    page = S.main_page
    if S.app_ready and page is not None:
        scan = scan_identity_terms(page)
        hits = scan.get("hits", [])
        package_ok = bool(S.static.get("package_ok"))
        problems = []
        if hits:
            problems.append("termos antigos encontrados: " + "; ".join(f"{h.get('source')}={h.get('terms')} ({h.get('sample', '')[:70]})" for h in hits[:5]))
        if not package_ok:
            problems.append(f"package.json name={S.static.get('package_name')!r} (esperado 'money-radar-ai')")
        details = problems or [f"0 termos proibidos em DOM/título/meta/favicon/recursos/URL; package.json name='money-radar-ai'"]
        R.set("S-01", not problems, details=details, error="; ".join(problems))


def handle_incomplete(page) -> None:
    S.app_ready = False
    S.app_state = "incompleto"
    try:
        st = page.evaluate(READY_JS) or {}
    except Exception:
        st = {}
    scan = scan_identity_terms(page) if page is not None else {"hits": []}
    shot(page, "00-estado-atual.png")
    shot_rel = ev_path("00-estado-atual.png")
    hits = scan.get("hits", [])
    detail = f"app não montou: title={st.get('title')!r}; loader antigo visível={st.get('loaderVisible')}; trecho='{str(st.get('txt', ''))[:110]}'; termos antigos={[(h.get('source'), h.get('terms')) for h in hits]}"
    reason = "app incompleto (frontend ainda não integrado): " + detail
    if R.current is not None:
        R.current = None
    R.set("L-01", False, blocked=True, error=reason, details=[detail], evidence=[shot_rel] if shot_rel else [],
          steps=["Abrir BASE_URL no Chrome", "Aguardar o carregamento da landing"])
    R.set("T-04", False, blocked=True, error="não avaliável com o app incompleto: " + detail,
          details=[f"eventos capturados antes da parada: console={len(S.console_errors)}, http={len(S.http_errors)}"])
    for c in CRITERIA:
        cid = c["id"]
        if cid in R.results:
            continue
        if cid in ("T-01", "T-02", "T-03", "T-05", "T-06"):
            continue
        if cid == "S-01":
            R.set(cid, False, blocked=True, error="app incompleto; identidade antiga detectada: " + str([(h.get("source"), h.get("terms")) for h in hits])[:240], details=[detail])
        else:
            R.set(cid, False, blocked=True, error=reason)


def block_untouched(default_reason: str) -> None:
    for c in CRITERIA:
        cid = c["id"]
        if cid in R.results:
            continue
        if cid in PENDING_SUITE and S.app_ready:
            R.set(cid, False, blocked=True, error="cobertura automatizada pendente na suíte (follow-up pós-integração); ver qa/PLANO-DE-QA.md")
        else:
            R.set(cid, False, blocked=True, error=default_reason)


def build_report(duration_s: float, server_msg: str) -> dict[str, Any]:
    results = [R.results[c["id"]].to_dict(c) for c in CRITERIA if c["id"] in R.results]
    for c in CRITERIA:
        if c["id"] not in R.results:
            results.append(Result(id=c["id"], status="FAIL", blocked=True, error="critério não executado").to_dict(c))
    passed = sum(1 for r in results if r["status"] == "PASS")
    failed = sum(1 for r in results if r["status"] == "FAIL")
    blocked = sum(1 for r in results if r["status"] == "FAIL" and r["blocked"])
    confirmed = sum(1 for r in results if r["status"] == "FAIL" and not r["blocked"])
    flow_safe: dict[str, Any] = {}
    for k, v in S.flow.items():
        if k in ("map_storage", "wizard_manual"):
            continue
        try:
            json.dumps(v)
            flow_safe[k] = v
        except Exception:
            flow_safe[k] = str(v)[:300]
    return {
        "generated_at": now_iso(),
        "duration_s": round(duration_s, 1),
        "base_url": S.base_url,
        "app_state": S.app_state,
        "api_mode": S.api_mode,
        "health": S.health,
        "server": server_msg,
        "environment": {"python": sys.version.split()[0], "node": _node_version(), "chrome": str(DEFAULT_CHROME), "chrome_exists": DEFAULT_CHROME.exists()},
        "suite": {
            "criteria_total": len(results),
            "criteria_implemented_nesta_rodada": sorted(set(c["id"] for c in CRITERIA) - PENDING_SUITE),
            "criteria_pendentes_follow_up": sorted(PENDING_SUITE),
        },
        "summary": {"pass": passed, "fail": failed, "fail_blocked": blocked, "fail_confirmed": confirmed, "total": len(results)},
        "results": results,
        "artifacts": {"screenshots": S.screenshots, "screenshots_dir": "qa-artifacts/screenshots", "logs_dir": "qa-artifacts/logs"},
        "flow": flow_safe,
        "notes": S.notes,
        "console_errors_unexpected": S.console_errors[:20],
        "http_errors_unexpected": S.http_errors[:20],
        "expected_events_ignored": {"console": len(S.expected_console), "http": len(S.expected_http)},
        "external_requests": S.external_requests[:20],
    }


def _node_version() -> str:
    try:
        out = subprocess.run(["node", "--version"], capture_output=True, text=True, timeout=10)
        return out.stdout.strip()
    except Exception:
        return "desconhecido"


def status_label(r: dict[str, Any]) -> str:
    if r["status"] == "PASS":
        return "PASS"
    return "FAIL (bloqueado)" if r.get("blocked") else "FAIL"


def render_markdown(report: dict[str, Any]) -> str:
    s = report["summary"]
    lines: list[str] = []
    lines.append("# Relatório E2E — Money Radar AI")
    lines.append("")
    lines.append(f"- Gerado em: {report['generated_at']} ({report['duration_s']} s)")
    lines.append(f"- URL: {report['base_url']}")
    lines.append(f"- Estado do app: **{report['app_state']}** | modo da API: {report['api_mode']}")
    lines.append(f"- Servidor: {report['server']}")
    lines.append("")
    lines.append("## Resumo")
    lines.append("")
    lines.append(f"- **{s['pass']} PASS** / {s['fail']} FAIL ({s['fail_blocked']} bloqueados por app incompleto ou cobertura pendente; {s['fail_confirmed']} defeitos confirmados) — total {s['total']} critérios")
    if report["app_state"] == "incompleto":
        lines.append("- **Rodada preliminar:** o frontend ainda não estava integrado; os FAIL com “bloqueado” não são defeitos finais do produto.")
    pending = report.get("suite", {}).get("criteria_pendentes_follow_up", [])
    if pending:
        lines.append("- Critérios com cobertura automatizada ainda pendente nesta suíte: " + ", ".join(pending))
    lines.append("")
    confirmed = [r for r in report["results"] if r["status"] == "FAIL" and not r.get("blocked")]
    if confirmed:
        lines.append("## Defeitos confirmados (FAIL sem bloqueio)")
        lines.append("")
        for r in sorted(confirmed, key=lambda x: (x["priority"], x["id"])):
            lines.append(f"### {r['id']} [{r['priority']}] — {r['title']}")
            lines.append("")
            lines.append(f"- **Erro:** {r['error']}")
            for d in r.get("details", [])[:8]:
                lines.append(f"- {str(d)[:300]}")
            if r.get("evidence"):
                lines.append("- **Evidências:** " + ", ".join(str(e) for e in r["evidence"]))
            if r.get("reproduction_steps"):
                lines.append("- **Passos:** " + " → ".join(r["reproduction_steps"]))
            lines.append("")
    lines.append("## Matriz de resultados")
    lines.append("")
    current_cat = None
    for r in report["results"]:
        if r["category"] != current_cat:
            current_cat = r["category"]
            lines.append("")
            lines.append(f"### {current_cat}")
            lines.append("")
            lines.append("| ID | Sev. | Status | Critério | Evidência / motivo |")
            lines.append("| --- | --- | --- | --- | --- |")
        ev = "; ".join(str(e) for e in r.get("evidence", []))[:150]
        msg = r.get("error") or "; ".join(str(d) for d in r.get("details", [])[:2])[:150]
        if r["status"] == "PASS":
            msg = "; ".join(str(d) for d in r.get("details", [])[:2])[:150]
        cell = ((msg + (" | " + ev if ev else "")) if ev and ev not in msg else msg).replace("|", "/").replace("\n", " ")[:240]
        lines.append(f"| {r['id']} | {r['priority']} | {status_label(r)} | {r['title']} | {cell} |")
    lines.append("")
    if report.get("flow"):
        lines.append("## Estado observado na execução")
        lines.append("")
        for k, v in report["flow"].items():
            if k in ("gen_obs", "landing_bytes"):
                continue
            lines.append(f"- `{k}`: {str(v)[:300]}")
        lines.append("")
    if report.get("notes"):
        lines.append("## Observações da execução")
        lines.append("")
        for n in report["notes"][:25]:
            lines.append(f"- {str(n)[:300]}")
        lines.append("")
    if report.get("artifacts", {}).get("screenshots"):
        lines.append("## Prints")
        lines.append("")
        for p in report["artifacts"]["screenshots"]:
            lines.append(f"- `{p}`")
        lines.append("")
    lines.append("## Próximos passos")
    lines.append("")
    lines.append("- Reprocessar com `python qa/e2e_money_radar.py --skip-static` após a integração do frontend.")
    lines.append("- Critérios marcados como bloqueados por cobertura pendente devem ser implementados/reexecutados no follow-up.")
    lines.append("")
    return "\n".join(lines)


def write_reports(report: dict[str, Any]) -> tuple[Path, Path]:
    QA_DIR.mkdir(parents=True, exist_ok=True)
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    json_text = json.dumps(report, ensure_ascii=False, indent=2, default=str)
    md_text = render_markdown(report)
    jp = QA_DIR / "RELATORIO-E2E.json"
    mp = QA_DIR / "RELATORIO-E2E.md"
    jp.write_text(json_text, encoding="utf-8")
    mp.write_text(md_text, encoding="utf-8")
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")
    try:
        (REPORTS_DIR / f"relatorio-e2e-{ts}.json").write_text(json_text, encoding="utf-8")
        (REPORTS_DIR / f"relatorio-e2e-{ts}.md").write_text(md_text, encoding="utf-8")
    except Exception:
        pass
    return jp, mp


def print_console_summary(report: dict[str, Any], jp: Path, mp: Path) -> None:
    print("=" * 72)
    print("Money Radar AI — E2E")
    print(f"URL: {report['base_url']} | estado do app: {report['app_state']} | modo API: {report['api_mode']}")
    s = report["summary"]
    print(f"Resultado: {s['pass']} PASS, {s['fail']} FAIL ({s['fail_blocked']} bloqueados, {s['fail_confirmed']} confirmados) de {s['total']} critérios")
    for r in report["results"]:
        if r["status"] == "FAIL" and not r.get("blocked"):
            print(f"  [FAIL {r['priority']}] {r['id']}: {r['error'][:180]}")
    print(f"Relatórios: {jp.relative_to(ROOT)} | {mp.relative_to(ROOT)}")
    print(f"Prints: qa-artifacts/screenshots ({len(report['artifacts']['screenshots'])} arquivo(s))")
    print("=" * 72)


# ---------------------------------------------------------------------------
# Responsividade (R-320..R-1440) e alvos de toque (A-07)
# ---------------------------------------------------------------------------
def phase_responsive(browser) -> None:
    storage = S.storage_state or S.flow.get("map_storage")
    import copy as _copy

    def make_test(w: int):
        def t_resp():
            h = HEIGHTS[w]
            probs: list[str] = []
            details: list[str] = []
            evs: list[str] = []
            best_route = next((r for r in S.demo_report.get("routes", []) if r.get("id") == "best"), None) if S.demo_report else None
            # ---------- landing ----------
            ctx = new_context(browser, viewport={"width": w, "height": h})
            pg = new_page(ctx, f"resp-landing-{w}")
            try:
                goto_base(pg)
                R.check(wait_ready(pg, 15000), f"landing não montou em {w}px")
                pg.wait_for_timeout(500)
                ov_top = overflow_audit(pg)
                for p in overflow_problems(ov_top):
                    probs.append(f"landing/topo: {p}")
                cta = pg.evaluate(r"""
                () => {
                  const vis = (el) => { const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity || "1") > 0.05 && r.width > 2 && r.height > 2; };
                  const els = Array.from(document.querySelectorAll("a[href='#/raio-x'], [data-action='example']")).filter(vis).filter((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; });
                  return { count: els.length, names: els.slice(0, 4).map((e) => (e.innerText || "").replace(/\s+/g, " ").trim().slice(0, 40)) };
                }
                """) or {}
                if cta.get("count", 0) < 1:
                    probs.append("CTA principal da landing não está visível na primeira dobra")
                scroll_page(pg, "bottom")
                pg.wait_for_timeout(500)
                ov_bottom = overflow_audit(pg)
                for p in overflow_problems(ov_bottom):
                    probs.append(f"landing/fim: {p}")
                scroll_page(pg, 0)
                pg.wait_for_timeout(350)
                shot(pg, f"landing-{w}.png")
                if ev_path(f"landing-{w}.png"):
                    evs.append(ev_path(f"landing-{w}.png") or "")
                if w == 390:
                    S.touch.extend([{"context": "landing-390", **x} for x in touch_audit(pg)])
                details.append(f"landing {w}x{h}: overflow topo={ov_top.get('docOverflow')}px, fim={ov_bottom.get('docOverflow')}px; CTA na 1ª dobra={cta.get('count')}")
            finally:
                try:
                    ctx.close()
                except Exception:
                    pass
            # ---------- mapa ----------
            if not storage:
                probs.append("estado salvo indisponível para abrir o mapa responsivo")
            else:
                ctx2 = new_context(browser, viewport={"width": w, "height": h}, storage_state=_copy.deepcopy(storage))
                pg2 = new_page(ctx2, f"resp-map-{w}")
                try:
                    goto_hash(pg2, "#/mapa")
                    ready = wait_ready(pg2, 15000)
                    st, info, _ = wait_for_map(pg2, 18000) if ready else ("not_ready", {}, 0)
                    if st != "ready":
                        probs.append(f"mapa não abriu em {w}px (status={st}, ready={ready})")
                    else:
                        pg2.wait_for_timeout(450)
                        ovt = overflow_audit(pg2)
                        for p in overflow_problems(ovt):
                            probs.append(f"mapa/topo: {p}")
                        hdr = tag_header(pg2)
                        pill = pg2.evaluate(r"""
                        () => {
                          const p = document.querySelector(".ws-goal-pill");
                          if (!p) return {found:false};
                          const r = p.getBoundingClientRect(); const cs = getComputedStyle(p);
                          return {found:true, visible: cs.display !== "none" && cs.visibility !== "hidden" && r.width > 10 && r.height > 10 && r.top >= -2 && r.top < window.innerHeight, text: (p.innerText || "").replace(/\s+/g, " ").trim(), title: p.getAttribute("title") || ""};
                        }
                        """) or {}
                        text_hdr = (hdr.get("text", "") or "") + " " + str(pill.get("text", "")) + " " + str(pill.get("title", ""))
                        goal_visible = bool(hdr.get("found") and pill.get("found") and pill.get("visible") and rx(r"objetivo", text_hdr) and rx(r"quitar|8 mil|8\.000", text_hdr))
                        if not goal_visible:
                            probs.append(f"cabeçalho/objetivo não visível no topo do mapa em {w}px (header={hdr.get('found')}, pill={pill}, texto='{str(hdr.get('text', ''))[:80]}')")
                        scroll_page(pg2, "bottom")
                        pg2.wait_for_timeout(450)
                        ovb = overflow_audit(pg2)
                        for p in overflow_problems(ovb):
                            probs.append(f"mapa/fim: {p}")
                        scroll_page(pg2, 0)
                        pg2.wait_for_timeout(350)
                        shot(pg2, f"mapa-{w}.png")
                        if ev_path(f"mapa-{w}.png"):
                            evs.append(ev_path(f"mapa-{w}.png") or "")
                        if w == 390:
                            S.touch.extend([{"context": "mapa-390", **x} for x in touch_audit(pg2)])
                        details.append(f"mapa {w}x{h}: overflow topo={ovt.get('docOverflow')}px, fim={ovb.get('docOverflow')}px; cabeçalho/objetivo visível={goal_visible}")
                        # painel/bottom sheet nas larguras mobile
                        if w in (320, 390):
                            sel = click_text(pg2, r"ver melhor caminho", prefer=r"ver melhor caminho", required=False)
                            if sel is None:
                                chip = pg2.locator("[data-action='select-route'][data-route='best']").first
                                if chip.count() > 0 and chip.is_visible():
                                    chip.click()
                            pg2.wait_for_timeout(950)
                            panel = tag_panel(pg2, best_route)
                            if panel.get("found"):
                                rect = panel.get("rect") or {}
                                if rect.get("left", -99) < -1 or rect.get("right", 99999) > w + 1:
                                    probs.append(f"painel de rota ultrapassa a viewport em {w}px: {rect}")
                                for p in overflow_problems(overflow_audit(pg2)):
                                    probs.append(f"mapa+painel: {p}")
                                shot(pg2, f"mapa-{w}-painel.png")
                                if ev_path(f"mapa-{w}-painel.png"):
                                    evs.append(ev_path(f"mapa-{w}-painel.png") or "")
                                details.append(f"painel mobile em {w}px: {rect.get('left')}..{rect.get('right')} (viewport {w}px)")
                                S.flow[f"mobile_panel_{w}"] = {"ok": True, "rect": rect}
                            else:
                                details.append("painel/bottom sheet não abriu no mobile (ver M-04)")
                                S.flow[f"mobile_panel_{w}"] = {"ok": False}
                            close_route_panel(pg2)
                finally:
                    try:
                        ctx2.close()
                    except Exception:
                        pass
            for d in details:
                R.note(d)
            if evs and R.current is not None:
                R.current.evidence.extend([e for e in evs if e not in R.current.evidence])
            R.check(not probs, "; ".join(probs[:6]))
            R.note("0 problemas de overflow/visibilidade nas duas telas")
        return t_resp

    for w in WIDTHS:
        R.run(f"R-{w}", make_test(w), steps=[
            f"Abrir a landing em viewport {w}x{HEIGHTS[w]} e rolar até o fim; medir overflow horizontal",
            f"Abrir #/mapa com o mapa salvo em {w}x{HEIGHTS[w]} e rolar até o fim; medir overflow e cabeçalho",
            "Em 320/390: abrir painel de rota e conferir limites na viewport",
        ])


# ---------------------------------------------------------------------------
# prefers-reduced-motion (A-06)
# ---------------------------------------------------------------------------
def phase_reduced_motion(browser) -> None:
    import copy as _copy

    def t_a06():
        storage = S.storage_state or S.flow.get("map_storage")
        probs: list[str] = []
        details: list[str] = []
        evs: list[str] = []
        # Landing com movimento reduzido
        ctx = new_context(browser, viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
        pg = new_page(ctx, "rm-landing")
        try:
            goto_base(pg)
            R.check(wait_ready(pg, 15000), "landing não montou com prefers-reduced-motion")
            pg.wait_for_timeout(650)
            anim = anim_audit(pg)
            shot(pg, "reduced-motion-landing.png")
            if ev_path("reduced-motion-landing.png"):
                evs.append(ev_path("reduced-motion-landing.png") or "")
            if not anim.get("reduce"):
                probs.append("matchMedia('(prefers-reduced-motion: reduce)') não ficou ativo")
            if anim.get("error"):
                probs.append(f"auditoria de animações falhou: {anim.get('error')}")
            if anim.get("running"):
                probs.append(f"animações longas em execução na landing: {anim.get('running')[:3]}")
            if anim.get("cssLong"):
                probs.append(f"animações CSS >100ms na landing: {anim.get('cssLong')[:3]}")
            h1 = anim.get("h1") or {}
            if not h1 or float(h1.get("opacity", 1) or 1) < 0.9 or h1.get("visibility") == "hidden" or int(h1.get("h", 0) or 0) < 10:
                probs.append(f"h1 não está legível com movimento reduzido: {h1}")
            scroll_page(pg, "bottom")
            pg.wait_for_timeout(250)
            scroll_page(pg, 0)
            details.append(f"landing: reduce={anim.get('reduce')}; long running={len(anim.get('running', []))}; cssLong={len(anim.get('cssLong', []))}; h1 opacity={h1.get('opacity')}")
        finally:
            try:
                ctx.close()
            except Exception:
                pass
        # Mapa com movimento reduzido
        map_long = 0
        map_css = 0
        panel_ok = False
        if not storage:
            probs.append("estado salvo indisponível para o mapa em movimento reduzido")
        else:
            ctx2 = new_context(browser, viewport={"width": 1440, "height": 900}, reduced_motion="reduce", storage_state=_copy.deepcopy(storage))
            pg2 = new_page(ctx2, "rm-map")
            try:
                goto_hash(pg2, "#/mapa")
                ready = wait_ready(pg2, 15000)
                st, info, _ = wait_for_map(pg2, 18000) if ready else ("not_ready", {}, 0)
                pg2.wait_for_timeout(750)
                anim2 = anim_audit(pg2)
                shot(pg2, "reduced-motion-mapa.png")
                if ev_path("reduced-motion-mapa.png"):
                    evs.append(ev_path("reduced-motion-mapa.png") or "")
                map_long = len(anim2.get("running", []) or [])
                map_css = len(anim2.get("cssLong", []) or [])
                if st != "ready":
                    probs.append(f"mapa não abriu com movimento reduzido (status={st})")
                if not anim2.get("reduce"):
                    probs.append("matchMedia reduce não ativo no mapa")
                if anim2.get("running"):
                    probs.append(f"animações longas no mapa: {anim2.get('running')[:3]}")
                if anim2.get("cssLong"):
                    probs.append(f"animações CSS >100ms no mapa: {anim2.get('cssLong')[:3]}")
                ginfo = tag_graph(pg2, "data-qa-graph", 8000)
                if not ginfo.get("found"):
                    probs.append("canvas do grafo ausente com movimento reduzido")
                else:
                    try:
                        pg2.locator("[data-qa-graph]").first.scroll_into_view_if_needed(timeout=2500)
                        pg2.wait_for_timeout(300)
                        gshot = shot(pg2, "reduced-motion-grafo.png", selector="[data-qa-graph]")
                        gok, gmsg = graph_pixels_ok(analyze_shot(gshot), light=True)
                        if not gok:
                            probs.append("grafo em movimento reduzido: " + gmsg)
                        else:
                            details.append("mapa: grafo renderizado; " + gmsg)
                    except Exception as exc:
                        probs.append(f"não foi possível capturar o grafo com movimento reduzido: {str(exc).splitlines()[0]}")
                sel = click_text(pg2, r"ver melhor caminho", prefer=r"ver melhor caminho", required=False)
                if sel is not None:
                    pg2.wait_for_timeout(700)
                    best = next((r for r in S.demo_report.get("routes", []) if r.get("id") == "best"), None) if S.demo_report else None
                    panel_ok = bool(tag_panel(pg2, best).get("found"))
                if not panel_ok:
                    chip = pg2.locator("[data-action='select-route'][data-route='best']").first
                    if chip.count() > 0 and chip.is_visible():
                        chip.click()
                        pg2.wait_for_timeout(700)
                        best = next((r for r in S.demo_report.get("routes", []) if r.get("id") == "best"), None) if S.demo_report else None
                        panel_ok = bool(tag_panel(pg2, best).get("found"))
                if not panel_ok:
                    probs.append("painel de rota não abriu com movimento reduzido (interação quebrada)")
                details.append(f"mapa: reduce={anim2.get('reduce')}; long running={map_long}; cssLong={map_css}; painel operável={panel_ok}")
            finally:
                try:
                    ctx2.close()
                except Exception:
                    pass
        for d in details:
            R.note(d)
        if evs and R.current is not None:
            R.current.evidence.extend([e for e in evs if e not in R.current.evidence])
        R.check(not probs, "; ".join(probs[:6]))
    R.run("A-06", t_a06, steps=["Emular prefers-reduced-motion: reduce no Chrome", "Abrir a landing e auditar animações em execução e legibilidade do h1", "Abrir #/mapa, conferir grafo renderizado e painel operável sem animações longas"])


# ---------------------------------------------------------------------------
# XSS refletido (S-06) e armazenado (S-07)
# ---------------------------------------------------------------------------
def phase_xss(browser) -> None:
    import copy as _copy

    def t_s06():
        ctx = new_context(browser, viewport={"width": 1440, "height": 900})
        pg = new_page(ctx, "xss-refletido")
        try:
            goto_base(pg)
            R.check(wait_ready(pg, 15000), "landing não montou no teste de XSS refletido")
            open_wizard_by_click(pg)
            pg.wait_for_timeout(500)
            payload_title = '<img src=x onerror="window.__xss=1">'
            payload_notes = '<script>window.__xss=2</script> e <img src=x onerror="window.__xss=4">'
            try:
                manual_fill_wizard(pg, custom_title=payload_title, custom_notes=payload_notes)
            except CheckFail as exc:
                shot(pg, "xss-refletido-falha.png")
                R.check(False, f"não foi possível chegar à revisão com os payloads XSS: {exc}")
            pg.wait_for_timeout(350)
            shot(pg, "xss-revisao.png")
            if ev_path("xss-revisao.png") and R.current is not None:
                R.current.evidence.append(ev_path("xss-revisao.png") or "")
            res = pg.evaluate(r"""
            () => ({
              xss: (typeof window.__xss === "undefined") ? null : window.__xss,
              imgs: document.querySelectorAll("img[src='x']").length,
              inlineScripts: Array.from(document.querySelectorAll("script")).filter((s) => !s.src && /window\.__xss/.test(s.textContent || "")).length,
              errHandlers: Array.from(document.querySelectorAll("[onerror]")).length,
              text: (document.body.innerText || ""),
              inputs: Array.from(document.querySelectorAll("input, textarea")).map((e) => e.value || "").join(" ")
            })
            """) or {}
            txt = res.get("text", "")
            literal = ("<img" in txt.lower() or "onerror" in txt.lower()) and ("window.__xss=1" in txt or "window.__xss=2" in txt or "window.__xss=4" in txt)
            R.check(res.get("xss") is None, f"payload XSS executou no wizard/revisão (window.__xss={res.get('xss')!r})")
            R.check(res.get("imgs", 0) == 0 and res.get("inlineScripts", 0) == 0 and res.get("errHandlers", 0) == 0,
                    f"elemento injetado no DOM: img[src=x]={res.get('imgs')}, scripts inline={res.get('inlineScripts')}, onerror attrs={res.get('errHandlers')}")
            R.check(literal, "payload não aparece escapado como texto literal na revisão")
            R.note(f"XSS refletido neutralizado: window.__xss={res.get('xss')}; img injetado={res.get('imgs')}; texto literal exibido={literal}")
            R.note("payloads testados em objetivo (<img onerror>) e notas (<script> + <img onerror>)")
        finally:
            try:
                ctx.close()
            except Exception:
                pass
    R.run("S-06", t_s06, steps=["Abrir o wizard em contexto limpo", "Preencher objetivo com <img src=x onerror=...> e notas com <script> + <img onerror>", "Avançar até a revisão", "Verificar window.__xss, DOM injetado e texto escapado"])

    def t_s07():
        storage = S.storage_state or S.flow.get("map_storage")
        R.check(bool(storage), "estado salvo indisponível para o teste de XSS armazenado")
        ctx = new_context(browser, viewport={"width": 1440, "height": 900}, storage_state=_copy.deepcopy(storage))
        pg = new_page(ctx, "xss-armazenado")
        try:
            goto_hash(pg, "#/mapa")
            R.check(wait_ready(pg, 15000), "mapa não montou no teste de XSS armazenado")
            st, _, _ = wait_for_map(pg, 16000)
            R.check(st == "ready", f"mapa não abriu antes de adulterar o localStorage (status={st})")
            mod = pg.evaluate(r"""
            () => {
              const payload = '<img src=x onerror="window.__xss=7">';
              const key = Object.keys(localStorage).find((k) => k.endsWith(".maps") || k.includes("maps"));
              if (!key) return { ok: false, reason: "chave de mapas ausente", keys: Object.keys(localStorage) };
              let arr;
              try { arr = JSON.parse(localStorage.getItem(key)); } catch (e) { return { ok: false, reason: "JSON inválido" }; }
              if (!Array.isArray(arr) || !arr.length) return { ok: false, reason: "lista de mapas vazia" };
              for (const m of arr) {
                const rep = m.report || {};
                if (rep.goal) { rep.goal.title = payload; rep.goal.centerLabel = payload; rep.goal.amountLabel = payload; rep.goal.deadlineLabel = payload; }
                if (rep.verdict) { rep.verdict.headline = payload; rep.verdict.summary = payload; }
                (rep.insights || []).forEach((i) => { i.title = payload; });
                (rep.causes || []).forEach((c) => { c.title = payload; });
                if (rep.scenario) { rep.scenario.headline = payload; rep.scenario.summary = payload; }
                (rep.routes || []).forEach((r) => { r.title = payload; r.summary = payload; (r.steps || []).forEach((s) => { s.title = payload; }); if (r.risks) r.risks = [payload]; });
                if (rep.comparison) { rep.comparison.best = payload; rep.comparison.worst = payload; rep.comparison.bottomLine = payload; }
                (rep.plan || []).forEach((p) => { p.title = payload; });
                rep.followUpQuestion = payload;
                if (m.input) { m.input.goalTitle = payload; m.input.scenarioTitle = payload; m.input.notes = payload; }
              }
              localStorage.setItem(key, JSON.stringify(arr));
              return { ok: true, key, count: arr.length };
            }
            """) or {}
            R.check(mod.get("ok"), f"não foi possível adulterar o localStorage: {mod}")
            pg.reload(wait_until="domcontentloaded", timeout=30000)
            ready = wait_ready(pg, 15000)
            st2, _, _ = wait_for_map(pg, 16000) if ready else ("not_ready", {}, 0)
            pg.wait_for_timeout(1000)
            shot(pg, "xss-armazenado.png")
            if ev_path("xss-armazenado.png") and R.current is not None:
                R.current.evidence.append(ev_path("xss-armazenado.png") or "")
            res = pg.evaluate(r"""
            () => ({
              xss: (typeof window.__xss === "undefined") ? null : window.__xss,
              imgs: document.querySelectorAll("img[src='x']").length,
              inlineScripts: Array.from(document.querySelectorAll("script")).filter((s) => !s.src && /window\.__xss/.test(s.textContent || "")).length,
              errHandlers: Array.from(document.querySelectorAll("[onerror]")).length,
              text: (document.body.innerText || "").slice(0, 4000),
              hash: location.hash
            })
            """) or {}
            txt = res.get("text", "")
            literal = "onerror" in txt.lower() or "<img" in txt.lower()
            R.note(f"localStorage adulterado em '{mod.get('key')}' ({mod.get('count')} mapa[s]); após reload: status={st2}, hash={res.get('hash')}; texto literal exibido={literal}")
            R.check(res.get("xss") is None, f"payload armazenado executou (window.__xss={res.get('xss')!r})")
            R.check(res.get("imgs", 0) == 0 and res.get("inlineScripts", 0) == 0 and res.get("errHandlers", 0) == 0,
                    f"elemento injetado após reload: img[src=x]={res.get('imgs')}, scripts inline={res.get('inlineScripts')}, onerror attrs={res.get('errHandlers')}")
            R.check(st2 == "ready", f"mapa não restaurou após adulterar o localStorage (status={st2})")
            R.check(literal, "payload adulterado não aparece escapado como texto na interface renderizada")
        finally:
            try:
                ctx.close()
            except Exception:
                pass
    R.run("S-07", t_s07, steps=["Abrir #/mapa em contexto isolado com localStorage salvo", "Substituir textos do relatório por <img src=x onerror=...>", "Recarregar a página", "Verificar execução, DOM injetado e exibição escapada"])


# ---------------------------------------------------------------------------
# Alvos de toque em contexto com touch/pointer coarse (A-07)
# ---------------------------------------------------------------------------
def phase_touch_targets(browser) -> None:
    storage = S.storage_state or S.flow.get("map_storage")
    import copy as _copy
    # Landing 390 com toque
    ctx = new_context(browser, viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    pg = new_page(ctx, "touch-landing-390")
    try:
        goto_base(pg)
        if wait_ready(pg, 15000):
            pg.wait_for_timeout(600)
            mq = pg.evaluate("() => ({coarse: matchMedia('(pointer: coarse)').matches, fine: matchMedia('(pointer: fine)').matches, touch: navigator.maxTouchPoints || 0, w: innerWidth})") or {}
            S.flow["touch_media_landing"] = mq
            S.touch.extend([{"context": "touch-landing-390", **x} for x in touch_audit(pg)])
        else:
            S.notes.append("contexto touch da landing não montou")
    except Exception as exc:
        S.notes.append(f"fase touch landing falhou: {type(exc).__name__}: {exc}")
    finally:
        try:
            ctx.close()
        except Exception:
            pass
    # Mapa 390 com toque
    if storage:
        ctx2 = new_context(browser, viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True, storage_state=_copy.deepcopy(storage))
        pg2 = new_page(ctx2, "touch-mapa-390")
        try:
            goto_hash(pg2, "#/mapa")
            if wait_ready(pg2, 15000):
                st, _, _ = wait_for_map(pg2, 16000)
                pg2.wait_for_timeout(500)
                mq2 = pg2.evaluate("() => ({coarse: matchMedia('(pointer: coarse)').matches, touch: navigator.maxTouchPoints || 0, w: innerWidth})") or {}
                S.flow["touch_media_mapa"] = mq2
                if st == "ready":
                    S.touch.extend([{"context": "touch-mapa-390", **x} for x in touch_audit(pg2)])
                else:
                    S.notes.append(f"mapa não abriu no contexto touch (status={st})")
            else:
                S.notes.append("contexto touch do mapa não montou")
        except Exception as exc:
            S.notes.append(f"fase touch mapa falhou: {type(exc).__name__}: {exc}")
        finally:
            try:
                ctx2.close()
            except Exception:
                pass


# ---------------------------------------------------------------------------
# Critérios finais adicionais (A-04, A-06, A-07, S-02..S-05)
# ---------------------------------------------------------------------------
def finalize_extra_collected() -> None:
    page = S.main_page
    landing_txt = S.audit.get("landing_text", "") or ""
    map_txt = page_text(page) if page is not None else ""
    # S-02 — copy honesta
    hits: list[str] = []
    pats = [
        ("depoimentos/prova fabricada", r"depoimentos?|o que (nossos|os) clientes dizem|avaliacoes? de clientes|nota \d([.,]\d)?\s*/\s*5|estrelas no (google|app)"),
        ("contador falso de usuarios", r"\d[\d.,]*\s*(mil|milhoes|milhares)?\s*(de\s+)?(usuarios|clientes|pessoas|familias)\b"),
        ("urgencia falsa", r"ultimas vagas|vagas limitadas|somente hoje|so hoje|oferta termina|tempo limitado|ultima chance|expira (em|hoje)|corra (e|para)"),
        ("promessa de retorno", r"(?<!nao )(?<!sem )(?<!nao )retorno garantido|(?<!nao )(?<!sem )rentabilidade garantida|(?<!nao )(?<!sem )lucro garantido|(?<!nao )(?<!sem )garantimos (retorno|lucro|rendimento)|(?<!nao )(?<!sem )prometemos (retorno|lucro|ganhos|rentabilidade)|(?<!nao )fique rico|(?<!nao )enriqueca|dinheiro facil garantido|ganhe dinheiro (facil|todo)"),
        ("emoji de foguete", r"🚀"),
    ]
    for name, pat in pats:
        found = find_rx(pat, landing_txt + "\n" + map_txt)
        if found:
            hits.append(f"{name}: {found[:3]}")
    if landing_txt:
        R.set("S-02", not hits, details=hits if hits else ["0 padrões de copy desonesta encontrados em landing + mapa (sem depoimentos, contadores, urgência, promessa de retorno ou 🚀)"],
              error="copy proibida encontrada: " + "; ".join(hits[:4]))
    else:
        R.set("S-02", False, blocked=True, error="texto da landing não coletado para auditoria de copy")

    # S-03 — aviso educativo e hipóteses
    disc_landing = bool(rx(r"aviso de educacao financeira", landing_txt) and rx(r"aconselhamento financeiro|nao (e|constitui) (uma )?recomendacao|educacao financeira", landing_txt))
    disc_map = False
    hyp_note = ""
    try:
        info = page.evaluate(r"""
        () => {
          const d = document.querySelector(".ws-disclaimer, [aria-label='Aviso de educa\u00e7\u00e3o financeira']");
          const h = document.querySelector(".hypothesis-note");
          const f = Array.from(document.querySelectorAll("footer, [role='contentinfo']")).map((e) => e.innerText || "").join(" ");
          return { disc: d ? (d.innerText || "") : "", hyp: h ? (h.innerText || "") : "", foot: f.slice(0, 1500) };
        }
        """) or {}
        disc_map = bool(rx(r"aconselhamento financeiro|educacao financeira|nao (e|constitui) (uma )?recomendacao|nao constitui", info.get("disc", "")) and len(info.get("disc", "").strip()) > 20)
        hyp_note = info.get("hyp", "")
        hyp_ok = bool(rx(r"hipoteses?|hipotese", hyp_note + "\n" + map_txt) and rx(r"nao diagnosticos?|nao (sao|e) diagnostico|nao (sao|e) (verdades|certezas)", hyp_note + "\n" + map_txt))
    except Exception as exc:
        hyp_ok = False
        R.note(f"falha ao ler disclaimer/hipóteses no mapa: {exc}")
    probs = []
    if not disc_landing:
        probs.append("aviso de educação financeira ausente no footer da landing")
    if not disc_map:
        probs.append("aviso de educação financeira ausente/insuficiente no mapa (.ws-disclaimer)")
    if not hyp_ok:
        probs.append("causas não estão claramente marcadas como hipóteses, não diagnósticos")
    R.set("S-03", not probs, details=probs or [f"landing: aviso no footer presente; mapa: disclaimer presente={disc_map}; hipóteses: '{hyp_note.replace(chr(10), ' ')[:120]}'"],
          error="; ".join(probs))

    # S-04 — privacidade na coleta
    forbidden_fields: list[str] = []
    for c in S.controls_seen:
        tag = str(c.get("tag") or "")
        typ = str(c.get("type") or "").lower()
        if typ == "password":
            forbidden_fields.append(f"input[type=password] em {c.get('context')}")
            continue
        if tag == "input" and typ in ("checkbox", "radio", "submit", "button"):
            continue
        meta = " ".join(str(c.get(k) or "") for k in ("name", "id", "label", "placeholder", "ariaLabel"))
        if rx(r"\b(cpf|senha|cartao de credito|numero do cartao|cvv|codigo de seguranca|validade|agencia|conta corrente|dados bancarios)\b", meta):
            forbidden_fields.append(f"{tag}[{typ}] {c.get('name') or c.get('id')} em {c.get('context')} -> '{meta[:70]}'")
    probs = []
    if forbidden_fields:
        probs.append("campos sensíveis/pagamento encontrados: " + "; ".join(forbidden_fields[:4]))
    if not S.flow.get("wizard_privacy_ok"):
        probs.append("aviso de privacidade não confirmado na revisão do wizard")
    if not rx(r"privacidade", landing_txt) or not rx(r"google gemini|nao ficam guardados|nao (guardamos|armazenamos|vendemos)|sem cpf|nao pedimos cpf", landing_txt):
        probs.append("seção de privacidade/uso do Gemini ausente na landing")
    if not rx(r"sem cobranca real|nao (ha|existe|teremos) cobranca|nenhuma cobranca|nao cobramos|nada (e|sera) cobrado|sem (nenhuma )?cobranca|cobranca real", landing_txt + "\n" + map_txt):
        probs.append("aviso de ausência de cobrança real não encontrado")
    if not S.flow.get("landing_pro_modal_found") and not S.flow.get("pro_modal", {}).get("found"):
        R.note("modal Pro não observado para auditoria de privacidade (ver PRO-01)")
    R.set("S-04", not probs, details=probs or [f"controles auditados={len(S.controls_seen)}; nenhum campo pede CPF/senha/cartão/dados bancários; privacidade na landing e no wizard confirmadas; aviso de cobrança real presente"],
          error="; ".join(probs))

    # S-05 — URL e rede
    probs = []
    try:
        url_parts = page.evaluate("() => ({ href: location.href, path: location.pathname, search: location.search, hash: location.hash })") or {}
    except Exception:
        url_parts = {}
    url = url_parts.get("href", "")
    url_data = f"{url_parts.get('path', '')}{url_parts.get('search', '')}{url_parts.get('hash', '')}"
    leak_rx = r"quitar|8000|8\.000|4200|4\.200|celular|salario|cartao|exemplo\.com|@"
    if not url:
        probs.append("URL atual não pôde ser lida")
    elif rx(leak_rx, url_data):
        probs.append(f"URL/hash contém dados do raio-x: {url} (trecho analisado: {url_data})")
    if S.external_requests:
        probs.append(f"requisições externas: {S.external_requests[:4]}")
    bad_posts = [f"{r.get('method')} {r.get('path')}" for r in S.requests if r.get("method") == "POST" and r.get("path") not in ("/api/analyze", "/api/leads")]
    if bad_posts:
        probs.append(f"POST para endpoints não previstos: {bad_posts[:5]}")
    from urllib.parse import urlparse, parse_qs
    query_leaks = []
    for r in S.requests:
        try:
            u = urlparse(r.get("url", ""))
            if u.query and rx(leak_rx, u.query):
                query_leaks.append(f"{r.get('method')} {r.get('path')}?{u.query[:80]}")
        except Exception:
            pass
    if query_leaks:
        probs.append(f"dados financeiros em query string: {query_leaks[:4]}")
    paths_count: dict[str, int] = {}
    for r in S.requests:
        if r.get("method") == "POST":
            paths_count[r.get("path", "?")] = paths_count.get(r.get("path", "?"), 0) + 1
    for required in ("/api/analyze", "/api/leads"):
        if required not in paths_count:
            R.note(f"nenhum POST para {required} observado no fluxo desta rodada")
    R.set("S-05", not probs, details=probs or [f"URL final={url}; hosts externos=0; POSTs observados={paths_count}; nenhuma query string com dados financeiros"],
          error="; ".join(probs))

    # A-04 — teclado
    kb_open = bool(S.flow.get("keyboard_open"))
    list_kb = bool(S.flow.get("list_keyboard_ok"))
    esc_ok = bool(S.flow.get("escape_modal_ok"))
    esc_focus = bool(S.flow.get("escape_focus_return"))
    probs = []
    if not kb_open:
        probs.append("Tab+Enter não abriu o wizard a partir da landing")
    if not list_kb:
        probs.append("teclado no modo lista não abriu o painel/voltou ao grafo")
    if not esc_ok:
        probs.append("Escape não fechou o modal de Meus mapas")
    if not esc_focus:
        probs.append("foco não retornou ao gatilho após fechar o modal com Escape")
    R.set("A-04", not probs, details=probs or [f"Tab+Enter abriu o wizard ('{S.flow.get('keyboard_open_name')}', {S.flow.get('keyboard_open_tabs')} Tabs); teclado na lista: {S.flow.get('list_keyboard_note')}; Esc fechou modal e devolveu foco ao gatilho"],
          error="; ".join(probs))

    # A-07 — alvos de toque (390, contexto touch/pointer coarse)
    touch = [x for x in S.touch if str(x.get("context", "")).startswith("touch-")]
    if not touch:
        R.set("A-07", False, blocked=True, error="auditoria de alvos de toque em 390px indisponível (contexto touch não coletou dados)")
    else:
        primary_rx = r"criar meu mapa|ver mapa de exemplo|quero o pro|desbloquear tudo|gerar meu mapa|tentar novamente|continuar|entrar no meu|ver meu mapa"
        fails: list[str] = []
        notes: list[str] = []
        checked = 0
        for el in touch:
            name = str(el.get("name") or "")
            cls = str(el.get("cls") or "")
            disp = str(el.get("display") or "")
            tag_ = str(el.get("tag") or "")
            w_, h_ = int(el.get("w", 0) or 0), int(el.get("h", 0) or 0)
            if w_ < 4 or h_ < 4:
                continue
            if rx(r"^money radar|pular para", name) or "pular para" in name:
                continue
            # apenas botões/CTAs de fato (classes .btn ou <button>); links editoriais do footer não são CTA primário
            btn_like = ("btn" in fold(cls)) or tag_ == "button"
            is_primary = bool(rx(primary_rx, name)) and btn_like
            is_icon = bool(el.get("iconOnly"))
            is_header = bool(el.get("header"))
            if is_primary and (h_ < 44 or w_ < 44):
                fails.append(f"{el.get('context')}: CTA '{name[:38]}' <{tag_} .{cls[:26]}> com {w_}x{h_} (<44px)")
            elif is_header and not is_icon and h_ < 44:
                fails.append(f"{el.get('context')}: botão de cabeçalho '{name[:38]}' <{tag_} .{cls[:26]}> com {w_}x{h_} (altura <44px)")
            elif is_icon and (w_ < 40 or h_ < 40):
                fails.append(f"{el.get('context')}: botão só ícone '{name[:38]}' <{tag_} .{cls[:26]}> com {w_}x{h_} (<40x40)")
            elif btn_like and h_ < 44 and (is_primary or is_header or is_icon):
                notes.append(f"{name[:32]} {w_}x{h_}")
            if is_primary or is_header or is_icon:
                checked += 1
            if h_ < 36 and not is_primary and not is_icon and not is_header:
                notes.append(f"controle secundário '{name[:28]}' {w_}x{h_}")
        mq_info = f"pointer coarse={S.flow.get('touch_media_landing', {}).get('coarse')}/{S.flow.get('touch_media_mapa', {}).get('coarse')}"
        R.note(f"alvos de toque em 390 ({mq_info}): {checked} controles primários/cabeçalho/ícone avaliados; observações: {notes[:8]}")
        R.set("A-07", not fails, details=fails[:12] if fails else [f"{checked} CTAs/botões de cabeçalho/ícones avaliados em 390px com toque ({mq_info}); todos >=44px (primários/cabeçalho) ou >=40x40 (ícones)"],
              error="; ".join(fails[:6]))


# ---------------------------------------------------------------------------
# Execução
# ---------------------------------------------------------------------------
def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="Suíte E2E Money Radar AI (Playwright Python)")
    ap.add_argument("--base-url", default=os.environ.get("BASE_URL", DEFAULT_BASE), help="URL do app (padrão: BASE_URL ou http://127.0.0.1:8000)")
    ap.add_argument("--no-server", action="store_true", help="não tenta subir o servidor; falha se BASE_URL não responder")
    ap.add_argument("--headed", action="store_true", help="abre o Chrome visível (depuração)")
    ap.add_argument("--skip-static", action="store_true", help="pula npm test/typecheck/build e demais verificações estáticas")
    return ap.parse_args()


def main() -> int:
    args = parse_args()
    t0 = time.time()
    S.base_url = args.base_url.rstrip("/")
    for d in (SHOTS_DIR, LOGS_DIR, REPORTS_DIR):
        d.mkdir(parents=True, exist_ok=True)
    try:
        S.demo_report = json.loads((ROOT / "server" / "demo-report.json").read_text(encoding="utf-8"))
    except Exception as exc:
        S.notes.append(f"demo-report.json indisponível: {exc}")
        S.demo_report = {}

    run_static_checks(args.skip_static)
    server = ServerManager(S.base_url, allow_start=not args.no_server)
    server_msg = ""
    try:
        ok, server_msg = server.ensure()
        S.static["server"] = server_msg
        if not ok:
            S.app_state = "servidor_indisponivel"
            S.notes.append(f"servidor indisponível: {server_msg}")
            block_untouched("servidor indisponível: " + server_msg)
        else:
            S.health = ServerManager.health(S.base_url) or {}
            S.api_mode = S.health.get("mode") or ("live" if S.health.get("aiConfigured") else "demo")
            with sync_playwright() as pw:
                browser = None
                try:
                    browser = pw.chromium.launch(
                        executable_path=str(DEFAULT_CHROME) if DEFAULT_CHROME.exists() else None,
                        headless=not args.headed,
                        args=["--disable-dev-shm-usage", "--no-first-run", "--disable-features=Translate,msEdgeTranslate"],
                    )
                    ctx = new_context(browser, viewport={"width": 1440, "height": 900})
                    page = new_page(ctx, "main")
                    S.main_context = ctx
                    S.main_page = page
                    try:
                        goto_base(page)
                    except Exception as exc:
                        S.notes.append(f"navegação inicial falhou: {exc}")
                    ready = wait_ready(page, 20000) if page is not None else False
                    if not ready:
                        handle_incomplete(page)
                    else:
                        S.app_ready = True
                        S.app_state = "executavel"
                        try:
                            phase_landing(page)
                        except Exception as exc:
                            S.notes.append(f"fase landing interrompida: {type(exc).__name__}: {exc}")
                        map_ok = False
                        try:
                            map_ok = phase_wizard_generation(page, ctx, browser)
                        except Exception as exc:
                            S.notes.append(f"fase wizard/geração interrompida: {type(exc).__name__}: {exc}")
                        if map_ok:
                            try:
                                S.storage_state = ctx.storage_state()
                            except Exception as exc:
                                S.notes.append(f"não foi possível capturar storage_state: {exc}")
                            for name, fn in (
                                ("mapa/lista", lambda: phase_map(page)),
                                ("Pro/leads", lambda: phase_pro(page)),
                                ("plano/exportação", lambda: (phase_plan(page, ctx), phase_export(page))),
                                ("Meus mapas", lambda: phase_meus_mapas(page)),
                                ("Reavaliar", lambda: phase_m10(browser)),
                                ("Excluir mapa", lambda: phase_p05(browser)),
                                ("Erro/retry da API", lambda: phase_w05(browser)),
                                ("XSS", lambda: phase_xss(browser)),
                                ("Responsivo", lambda: phase_responsive(browser)),
                                ("Alvos de toque", lambda: phase_touch_targets(browser)),
                                ("Reduced motion", lambda: phase_reduced_motion(browser)),
                            ):
                                try:
                                    fn()
                                except Exception as exc:
                                    S.notes.append(f"fase {name} interrompida: {type(exc).__name__}: {exc}")
                        else:
                            S.notes.append("mapa não abriu no fluxo principal; fases de mapa/Pro/plano não executadas")
                        try:
                            finalize_collected()
                            finalize_extra_collected()
                        except Exception as exc:
                            S.notes.append(f"finalização de auditorias falhou: {type(exc).__name__}: {exc}")
                        if not map_ok:
                            block_untouched("não executado: o mapa não abriu no fluxo principal (ver W-04)")
                        else:
                            block_untouched("não executado nesta rodada (ver observações)")
                finally:
                    if browser is not None:
                        try:
                            browser.close()
                        except Exception:
                            pass
    finally:
        server.stop()

    report = build_report(time.time() - t0, server_msg)
    jp, mp = write_reports(report)
    print_console_summary(report, jp, mp)
    s = report["summary"]
    if s["fail_confirmed"] > 0:
        return 1
    if s["fail_blocked"] > 0 or s["fail"] > 0:
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
