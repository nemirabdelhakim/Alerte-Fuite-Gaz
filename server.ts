import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.join(__dirname, 'data');
const ALERTS_FILE = path.join(DATA_DIR, 'alerts.json');
const ADMIN_PHONE = '0661970668';

const SIDI_ALI_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [0.35025, 36.05924], [0.36729, 36.05293], [0.38142, 36.05288], [0.38028, 36.03478],
  [0.37414, 36.02664], [0.39563, 36.01278], [0.42786, 36.02446], [0.44984, 36.01461],
  [0.45672, 36.00613], [0.45317, 35.99416], [0.45713, 35.98762], [0.45578, 35.97827],
  [0.46442, 35.99112], [0.47086, 35.98109], [0.47118, 35.98768], [0.47443, 35.98985],
  [0.48164, 35.98338], [0.49509, 35.98098], [0.49425, 35.97473], [0.49702, 35.97255],
  [0.51394, 35.98069], [0.51833, 35.98642], [0.52195, 35.97857], [0.51365, 35.97296],
  [0.52231, 35.96889], [0.53642, 35.97863], [0.53558, 35.98464], [0.54387, 35.98533],
  [0.54843, 35.99255], [0.55409, 35.98894], [0.55608, 35.99399], [0.55274, 36.00281],
  [0.5405, 36.01512], [0.54473, 36.02653], [0.54687, 36.05998], [0.55126, 36.06165],
  [0.5445, 36.075], [0.53367, 36.0782], [0.53156, 36.0959], [0.52149, 36.09608],
  [0.51896, 36.09092], [0.50362, 36.08938], [0.48538, 36.09975], [0.47658, 36.11355],
  [0.47801, 36.11774], [0.47137, 36.11928], [0.46456, 36.11665], [0.46144, 36.12112],
  [0.44732, 36.11968], [0.43852, 36.12306], [0.42634, 36.12175], [0.42171, 36.12719],
  [0.42062, 36.1398], [0.40588, 36.15211], [0.39924, 36.1457], [0.36709, 36.14128],
  [0.36486, 36.12576], [0.37176, 36.11309], [0.38216, 36.10874], [0.38458, 36.09287],
  [0.37468, 36.08783], [0.37375, 36.08342], [0.36864, 36.08388], [0.36715, 36.07562],
  [0.35772, 36.07007], [0.35025, 36.05924],
];

function isInsideSidiAli(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (latitude < 35.96888 || latitude > 36.15229 || longitude < 0.35025 || longitude > 0.55608) {
    return false;
  }
  let inside = false;
  for (let i = 0, j = SIDI_ALI_POLYGON.length - 1; i < SIDI_ALI_POLYGON.length; j = i++) {
    const xi = SIDI_ALI_POLYGON[i][0];
    const yi = SIDI_ALI_POLYGON[i][1];
    const xj = SIDI_ALI_POLYGON[j][0];
    const yj = SIDI_ALI_POLYGON[j][1];
    if (yi > latitude !== yj > latitude && longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function extractInvoiceRef(rawValue: string): string {
  const raw = rawValue.trim();
  if (!raw) return '';
  const labeled = raw.match(/(?:^|[|;\s\r\n])(?:REF|FAC|REFERENCE)\s*[:=]\s*([A-Z0-9-]{4,40})/i);
  if (labeled) {
    const d15 = labeled[1].match(/(\d{15})/);
    return d15 ? d15[1] : labeled[1].trim();
  }
  const iso15 = raw.match(/(?:^|[^\d])(\d{15})(?:[^\d]|$)/);
  if (iso15) return iso15[1];
  const s279 = raw.match(/(279\d{12})/);
  if (s279) return s279[1];
  const longD = raw.match(/(?:^|[^\d])(\d{12,18})(?:[^\d]|$)/);
  if (longD) return longD[1];
  return raw.split(/[|;\s\r\n]+/)[0].slice(0, 40);
}

interface AlertRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  invoiceRef: string;
  subscriberName: string;
  subscriberPhone: string;
  meterId: string;
  address: string;
  motifId: string;
  motifLabel: string;
  severity: 'critique' | 'elevee' | 'moderee';
  notes: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  smsTarget: string;
  smsBody: string;
  status: 'nouvelle' | 'equipe_envoyee' | 'securisee' | 'cloturee';
  dispatcherNote: string;
  source: string;
}

function ensureDataStore(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(ALERTS_FILE)) {
    fs.writeFileSync(ALERTS_FILE, JSON.stringify([], null, 2), 'utf-8');
  }
}

function readAlerts(): AlertRecord[] {
  ensureDataStore();
  try {
    const content = fs.readFileSync(ALERTS_FILE, 'utf-8');
    const parsed = JSON.parse(content);
    return Array.isArray(parsed) ? (parsed as AlertRecord[]) : [];
  } catch {
    return [];
  }
}

function writeAlerts(alerts: AlertRecord[]): void {
  ensureDataStore();
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(alerts, null, 2), 'utf-8');
}

const sseClients = new Set<Response>();

function broadcastEvent(event: string, payload: unknown): void {
  const message = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(message);
    } catch {
      sseClients.delete(client);
    }
  }
}

function resolveBaseUrl(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const protoHeader = req.headers['x-forwarded-proto'];
  const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function generateWin7PythonScript(serverUrl: string): string {
  return `# -*- coding: utf-8 -*-
"""
Alerte Gaz Administrateur — Sonelgaz · Sidi Ali
Edition Windows 7 (32-bit / x86) — Compatible Python 3.8
Fonctionnalites :
  - Reception temps reel des alertes depuis le serveur central
  - Importation directe d'un SMS recu (bouton "Coller SMS recu")
  - Alarme sonore Windows (winsound) lors d'une nouvelle fuite de gaz
  - Ouverture directe de la position GPS sur Google Maps
  - Mise a jour du statut d'intervention (Equipe envoyee / Securisee / Cloturee)
"""

import json
import re
import threading
import time
import urllib.request
import urllib.error
import webbrowser
import tkinter as tk
from tkinter import ttk, messagebox

try:
    import winsound
except ImportError:
    winsound = None

# Configuration par defaut
DEFAULT_SERVER_URL = "${serverUrl}"
ADMIN_PHONE = "${ADMIN_PHONE}"
POLL_INTERVAL_SECONDS = 4


class AlerteGazWin7Admin:
    def __init__(self, root):
        self.root = root
        self.root.title("Alerte Gaz Admin — Sonelgaz Sidi Ali (Windows 7 32-bit)")
        self.root.geometry("1120x680")
        self.root.configure(bg="#F3F6FA")

        self.server_url = tk.StringVar(value=DEFAULT_SERVER_URL)
        self.sound_enabled = tk.BooleanVar(value=True)
        self.status_text = tk.StringVar(value="Connexion au serveur...")
        self.known_ids = set()
        self.alerts_by_id = {}
        self.selected_id = None
        self.first_load = True

        self._build_ui()
        self._start_polling()

    def _build_ui(self):
        # Barre superieure Sonelgaz
        top_frame = tk.Frame(self.root, bg="#0F2A43", pady=10, padx=14)
        top_frame.pack(fill=tk.X)

        tk.Label(
            top_frame,
            text="ALERTE GAZ — SONELGAZ SIDI ALI (POSTE WINDOWS 7 32-BIT)",
            fg="#FFFFFF",
            bg="#0F2A43",
            font=("Segoe UI", 12, "bold"),
        ).pack(side=tk.LEFT)

        tk.Label(
            top_frame,
            text="Astreinte SMS active  |  Urgence : 3303",
            fg="#93C5FD",
            bg="#0F2A43",
            font=("Consolas", 11, "bold"),
        ).pack(side=tk.RIGHT)

        # Barre de configuration serveur
        cfg_frame = tk.Frame(self.root, bg="#FFFFFF", pady=8, padx=14, bd=1, relief=tk.SOLID)
        cfg_frame.pack(fill=tk.X, padx=12, pady=(10, 6))

        tk.Label(cfg_frame, text="URL Serveur :", bg="#FFFFFF", fg="#0F2A43", font=("Segoe UI", 9, "bold")).pack(side=tk.LEFT)
        tk.Entry(cfg_frame, textvariable=self.server_url, width=44, font=("Consolas", 9)).pack(side=tk.LEFT, padx=8)
        tk.Button(cfg_frame, text="Actualiser", command=self.fetch_once, bg="#005CA9", fg="#FFFFFF", relief=tk.FLAT, padx=12).pack(side=tk.LEFT, padx=4)
        tk.Button(cfg_frame, text="Coller SMS recu", command=self.open_sms_import_dialog, bg="#C8102E", fg="#FFFFFF", relief=tk.FLAT, padx=12).pack(side=tk.LEFT, padx=4)
        tk.Checkbutton(cfg_frame, text="Alarme sonore (winsound)", variable=self.sound_enabled, bg="#FFFFFF", fg="#0F2A43").pack(side=tk.LEFT, padx=10)
        tk.Label(cfg_frame, textvariable=self.status_text, bg="#FFFFFF", fg="#4A6178", font=("Segoe UI", 9)).pack(side=tk.RIGHT)

        # Corps principal : Tableau a gauche + Fiche detaillee a droite
        main_pane = tk.PanedWindow(self.root, orient=tk.HORIZONTAL, bg="#F3F6FA", sashwidth=6)
        main_pane.pack(fill=tk.BOTH, expand=True, padx=12, pady=6)

        # Tableau des alertes
        left_frame = tk.Frame(main_pane, bg="#FFFFFF", bd=1, relief=tk.SOLID)
        main_pane.add(left_frame, width=670)

        columns = ("heure", "facture", "motif", "gravite", "statut")
        self.tree = ttk.Treeview(left_frame, columns=columns, show="headings", selectmode="browse")
        self.tree.heading("heure", text="Heure")
        self.tree.heading("facture", text="Ref Facture")
        self.tree.heading("motif", text="Motif")
        self.tree.heading("gravite", text="Gravite")
        self.tree.heading("statut", text="Statut")

        self.tree.column("heure", width=120)
        self.tree.column("facture", width=130)
        self.tree.column("motif", width=210)
        self.tree.column("gravite", width=85)
        self.tree.column("statut", width=115)

        scrollbar = ttk.Scrollbar(left_frame, orient=tk.VERTICAL, command=self.tree.yview)
        self.tree.configure(yscrollcommand=scrollbar.set)
        self.tree.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        scrollbar.pack(side=tk.RIGHT, fill=tk.Y)
        self.tree.bind("<<TreeviewSelect>>", self._on_select)

        # Fiche detaillee de l'alerte
        right_frame = tk.Frame(main_pane, bg="#FFFFFF", bd=1, relief=tk.SOLID, padx=14, pady=12)
        main_pane.add(right_frame, width=410)

        tk.Label(right_frame, text="FICHE D'INTERVENTION", bg="#FFFFFF", fg="#0F2A43", font=("Segoe UI", 11, "bold")).pack(anchor=tk.W)

        self.detail_box = tk.Text(right_frame, height=19, wrap=tk.WORD, font=("Consolas", 9), bg="#F3F6FA", bd=1, relief=tk.SOLID, padx=8, pady=8)
        self.detail_box.pack(fill=tk.BOTH, expand=True, pady=(8, 10))
        self.detail_box.configure(state=tk.DISABLED)

        # Boutons d'action
        btn_grid = tk.Frame(right_frame, bg="#FFFFFF")
        btn_grid.pack(fill=tk.X)

        tk.Button(btn_grid, text="Ouvrir GPS sur Google Maps", command=self.open_maps, bg="#005CA9", fg="#FFFFFF", relief=tk.FLAT, pady=7).pack(fill=tk.X, pady=3)
        tk.Button(btn_grid, text="Marquer : Equipe envoyee", command=lambda: self.update_status("equipe_envoyee"), bg="#D97706", fg="#FFFFFF", relief=tk.FLAT, pady=6).pack(fill=tk.X, pady=3)
        tk.Button(btn_grid, text="Marquer : Zone securisee", command=lambda: self.update_status("securisee"), bg="#1B7F4B", fg="#FFFFFF", relief=tk.FLAT, pady=6).pack(fill=tk.X, pady=3)
        tk.Button(btn_grid, text="Cloturer l'alerte", command=lambda: self.update_status("cloturee"), bg="#4A6178", fg="#FFFFFF", relief=tk.FLAT, pady=6).pack(fill=tk.X, pady=3)

    def open_sms_import_dialog(self):
        win = tk.Toplevel(self.root)
        win.title("Importer un SMS recu")
        win.geometry("520x360")
        win.configure(bg="#F3F6FA")

        tk.Label(win, text="Collez le texte du SMS recu :", bg="#F3F6FA", fg="#0F2A43", font=("Segoe UI", 10, "bold")).pack(anchor=tk.W, padx=12, pady=(10, 4))
        txt = tk.Text(win, height=9, font=("Consolas", 10), bg="#FFFFFF", bd=1, relief=tk.SOLID)
        txt.pack(fill=tk.BOTH, expand=True, padx=12, pady=4)

        def submit_sms():
            raw = txt.get("1.0", tk.END).strip()
            if not raw:
                return
            ref_m = re.search(r"Ref(?:\\s*Facture)?\\s*:\\s*(.+)", raw, re.I)
            motif_m = re.search(r"Motif\\s*:\\s*(.+)", raw, re.I)
            tel_m = re.search(r"Tel(?:\\s*Abonne)?\\s*:\\s*([+\\d\\s]+)", raw, re.I)
            coord_m = re.search(r"(-?\\d{1,3}\\.\\d+)\\s*,\\s*(-?\\d{1,3}\\.\\d+)", raw)

            inv_ref = ref_m.group(1).strip() if ref_m else "SMS-RECU"
            motif = motif_m.group(1).strip() if motif_m else "Odeur de gaz"
            sub_phone = tel_m.group(1).strip() if tel_m else ""
            lat = float(coord_m.group(1)) if coord_m else None
            lon = float(coord_m.group(2)) if coord_m else None

            payload = json.dumps({
                "invoiceRef": inv_ref,
                "subscriberPhone": sub_phone,
                "motifLabel": motif,
                "severity": "critique",
                "latitude": lat,
                "longitude": lon,
                "smsTarget": "Astreinte SMS",
                "smsBody": raw,
                "source": "win7-sms-import",
            }).encode("utf-8")

            url = self.server_url.get().rstrip("/") + "/api/alerts"
            req = urllib.request.Request(url, data=payload, method="POST", headers={"Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=6):
                    win.destroy()
                    self.fetch_once()
            except Exception as exc:
                if lat is not None and lon is not None:
                    if messagebox.askyesno("Hors ligne", "Serveur inaccessible (" + str(exc) + "). Ouvrir Google Maps directement ?"):
                        webbrowser.open("https://maps.google.com/?q={},{}".format(lat, lon))
                else:
                    messagebox.showerror("Erreur", "Serveur inaccessible : " + str(exc))

        tk.Button(win, text="Enregistrer et afficher l'alerte", command=submit_sms, bg="#1B7F4B", fg="#FFFFFF", relief=tk.FLAT, pady=8, font=("Segoe UI", 10, "bold")).pack(fill=tk.X, padx=12, pady=12)

    def _play_alarm(self):
        if not self.sound_enabled.get():
            return
        if winsound is not None:
            def beep_seq():
                for _ in range(3):
                    winsound.Beep(1200, 220)
                    time.sleep(0.08)
            threading.Thread(target=beep_seq, daemon=True).start()
        else:
            self.root.bell()

    def _start_polling(self):
        def loop():
            while True:
                self.fetch_once()
                time.sleep(POLL_INTERVAL_SECONDS)
        threading.Thread(target=loop, daemon=True).start()

    def fetch_once(self):
        url = self.server_url.get().rstrip("/") + "/api/alerts"
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=6) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                self.root.after(0, lambda: self._apply_alerts(data))
        except Exception as exc:
            self.root.after(0, lambda: self.status_text.set("Hors ligne : " + str(exc)[:45]))

    def _apply_alerts(self, alerts):
        self.status_text.set("Connecte — {} alerte(s)".format(len(alerts)))
        new_crit_detected = False

        for item in alerts:
            aid = item.get("id")
            if aid not in self.known_ids:
                self.known_ids.add(aid)
                if not self.first_load and item.get("status") == "nouvelle":
                    new_crit_detected = True
            self.alerts_by_id[aid] = item

        self.first_load = False

        current_sel = self.selected_id
        for row in self.tree.get_children():
            self.tree.delete(row)

        for item in alerts:
            aid = item.get("id")
            created = (item.get("createdAt") or "")[:19].replace("T", " ")
            self.tree.insert(
                "",
                tk.END,
                iid=aid,
                values=(
                    created,
                    item.get("invoiceRef", ""),
                    item.get("motifLabel", ""),
                    (item.get("severity") or "").upper(),
                    item.get("status", ""),
                ),
            )

        if current_sel and current_sel in self.alerts_by_id:
            self.tree.selection_set(current_sel)
            self._render_detail(self.alerts_by_id[current_sel])

        if new_crit_detected:
            self._play_alarm()

    def _on_select(self, _event=None):
        sel = self.tree.selection()
        if not sel:
            return
        self.selected_id = sel[0]
        alert = self.alerts_by_id.get(self.selected_id)
        if alert:
            self._render_detail(alert)

    def _render_detail(self, alert):
        lat = alert.get("latitude")
        lng = alert.get("longitude")
        gps_str = "{:.6f}, {:.6f}".format(lat, lng) if (lat is not None and lng is not None) else "Non fourni"

        lines = [
            "ID ALERTE    : " + str(alert.get("id", "")),
            "DATE / HEURE : " + str(alert.get("createdAt", ""))[:19].replace("T", " "),
            "STATUT       : " + str(alert.get("status", "")).upper(),
            "GRAVITE      : " + str(alert.get("severity", "")).upper(),
            "----------------------------------------",
            "REF FACTURE  : " + str(alert.get("invoiceRef", "")),
            "ABONNE       : " + str(alert.get("subscriberName") or "Non renseigne"),
            "COMPTEUR     : " + str(alert.get("meterId") or "Non renseigne"),
            "ADRESSE      : " + str(alert.get("address") or "Non renseignee"),
            "TEL ABONNE   : " + str(alert.get("subscriberPhone") or "Non renseigne"),
            "----------------------------------------",
            "MOTIF        : " + str(alert.get("motifLabel", "")),
            "GPS          : " + gps_str,
            "PRECISION    : " + (str(alert.get("accuracy")) + " m" if alert.get("accuracy") else "N/A"),
            "----------------------------------------",
            "SMS RECU (ASTREINTE) :",
            str(alert.get("smsBody", "")),
        ]

        self.detail_box.configure(state=tk.NORMAL)
        self.detail_box.delete("1.0", tk.END)
        self.detail_box.insert(tk.END, "\\n".join(lines))
        self.detail_box.configure(state=tk.DISABLED)

    def open_maps(self):
        if not self.selected_id:
            messagebox.showinfo("Information", "Selectionnez d'abord une alerte.")
            return
        alert = self.alerts_by_id.get(self.selected_id)
        if not alert or alert.get("latitude") is None or alert.get("longitude") is None:
            messagebox.showwarning("GPS manquant", "Aucune coordonnee GPS n'est associee a cette alerte.")
            return
        url = "https://maps.google.com/?q={},{}".format(alert["latitude"], alert["longitude"])
        webbrowser.open(url)

    def update_status(self, new_status):
        if not self.selected_id:
            messagebox.showinfo("Information", "Selectionnez d'abord une alerte.")
            return
        url = self.server_url.get().rstrip("/") + "/api/alerts/" + self.selected_id
        payload = json.dumps({"status": new_status}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            method="PATCH",
            headers={"Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=6):
                self.fetch_once()
        except Exception as exc:
            messagebox.showerror("Erreur", "Impossible de mettre a jour : " + str(exc))


if __name__ == "__main__":
    root = tk.Tk()
    app = AlerteGazWin7Admin(root)
    root.mainloop()
`;
}

function generateWin7Hta(serverUrl: string): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<meta http-equiv="X-UA-Compatible" content="IE=edge" />
<title>Alerte Gaz Administrateur — Sonelgaz Sidi Ali (Windows 7 32-bit)</title>
<HTA:APPLICATION
  ID="AlerteGazAdminHTA"
  APPLICATIONNAME="AlerteGazAdmin"
  BORDER="thick"
  BORDERSTYLE="normal"
  CAPTION="yes"
  MAXIMIZEBUTTON="yes"
  MINIMIZEBUTTON="yes"
  SHOWINTASKBAR="yes"
  SINGLEINSTANCE="yes"
  SYSMENU="yes"
  VERSION="1.1"
  WINDOWSTATE="normal"
/>
<style>
  body { font-family: "Segoe UI", Tahoma, Arial, sans-serif; background: #F3F6FA; color: #0F2A43; margin: 0; padding: 0; }
  .topbar { background: #0F2A43; color: #FFFFFF; padding: 12px 18px; font-size: 15px; font-weight: bold; }
  .topbar span { float: right; color: #93C5FD; font-family: Consolas, monospace; }
  .toolbar { background: #FFFFFF; border-bottom: 1px solid #C9D6E3; padding: 10px 18px; font-size: 13px; }
  .toolbar input { width: 320px; padding: 5px 8px; font-family: Consolas, monospace; border: 1px solid #C9D6E3; }
  .btn { background: #005CA9; color: #FFFFFF; border: 0; padding: 6px 12px; cursor: pointer; font-weight: bold; }
  .btn-red { background: #C8102E; color: #FFFFFF; border: 0; padding: 6px 12px; cursor: pointer; font-weight: bold; }
  .btn-dark { background: #0F2A43; color: #FFFFFF; border: 0; padding: 5px 10px; cursor: pointer; }
  .btn-green { background: #1B7F4B; color: #FFFFFF; border: 0; padding: 5px 10px; cursor: pointer; }
  .container { padding: 14px 18px; }
  .smsbox { display: none; background: #FFFFFF; border: 2px solid #005CA9; padding: 12px; margin-bottom: 12px; }
  .smsbox textarea { width: 98%; height: 85px; font-family: Consolas, monospace; font-size: 12px; border: 1px solid #C9D6E3; padding: 6px; }
  table { width: 100%; border-collapse: collapse; background: #FFFFFF; border: 1px solid #C9D6E3; font-size: 13px; }
  th { background: #E5EDF5; text-align: left; padding: 8px 10px; border-bottom: 1px solid #C9D6E3; color: #0F2A43; }
  td { padding: 8px 10px; border-bottom: 1px solid #E5EDF5; vertical-align: top; }
  .crit { color: #C8102E; font-weight: bold; }
  .mono { font-family: Consolas, monospace; }
</style>
</head>
<body>
  <div class="topbar">
    ALERTE GAZ ADMINISTRATEUR — SONELGAZ SIDI ALI (WINDOWS 7 32-BIT)
    <span>ASTREINTE SMS ACTIVE | URGENCE : 3303</span>
  </div>
  <div class="toolbar">
    Serveur : <input id="srvUrl" type="text" value="${serverUrl}" />
    <button class="btn" onclick="loadAlerts()">Actualiser</button>
    <button class="btn-red" onclick="toggleSmsBox()">Coller SMS recu</button>
    <span id="statusInfo" style="margin-left:12px; color:#4A6178;">Initialisation...</span>
  </div>
  <div class="container">
    <div id="smsBox" class="smsbox">
      <b>Coller un SMS recu :</b><br/><br/>
      <textarea id="smsPaste" placeholder="ALERTE FUITE GAZ&#10;Ref: FAC-2026-00481&#10;Motif: Odeur de gaz&#10;Position: https://maps.google.com/?q=36.1024,0.4182"></textarea>
      <div style="margin-top:8px;">
        <button class="btn-green" onclick="importSms()">Enregistrer l'alerte</button>
        <button class="btn-dark" onclick="toggleSmsBox()">Fermer</button>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th>Heure</th>
          <th>Ref Facture</th>
          <th>Abonne / Adresse</th>
          <th>Motif d'alerte</th>
          <th>GPS</th>
          <th>Statut</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody id="alertsBody">
        <tr><td colspan="7">Chargement des alertes...</td></tr>
      </tbody>
    </table>
  </div>

<script type="text/javascript">
  function getXhr() {
    if (window.XMLHttpRequest) return new XMLHttpRequest();
    return new ActiveXObject("Microsoft.XMLHTTP");
  }

  function toggleSmsBox() {
    var el = document.getElementById("smsBox");
    el.style.display = (el.style.display === "block") ? "none" : "block";
  }

  function importSms() {
    var raw = document.getElementById("smsPaste").value;
    if (!raw || raw.replace(/\\s+/g, "") === "") return;
    var refM = raw.match(/Ref(?:\\s*Facture)?\\s*:\\s*([^\\r\\n]+)/i);
    var motifM = raw.match(/Motif\\s*:\\s*([^\\r\\n]+)/i);
    var telM = raw.match(/Tel(?:\\s*Abonne)?\\s*:\\s*([^\\r\\n]+)/i);
    var coordM = raw.match(/(-?\\d{1,3}\\.\\d+)\\s*,\\s*(-?\\d{1,3}\\.\\d+)/);
    var refVal = refM ? refM[1].replace(/^\\s+|\\s+$/g, "") : "SMS-RECU";
    var motifVal = motifM ? motifM[1].replace(/^\\s+|\\s+$/g, "") : "Odeur de gaz";
    var telVal = telM ? telM[1].replace(/^\\s+|\\s+$/g, "") : "";
    var latVal = coordM ? parseFloat(coordM[1]) : null;
    var lonVal = coordM ? parseFloat(coordM[2]) : null;

    var base = document.getElementById("srvUrl").value.replace(/\\/+$/, "");
    var xhr = getXhr();
    xhr.open("POST", base + "/api/alerts", true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onreadystatechange = function() {
      if (xhr.readyState === 4) {
        if (xhr.status >= 200 && xhr.status < 300) {
          document.getElementById("smsPaste").value = "";
          toggleSmsBox();
          loadAlerts();
        } else if (latVal !== null && lonVal !== null) {
          openMap(latVal, lonVal);
        }
      }
    };
    var body = '{"invoiceRef":"' + refVal.replace(/"/g, "") + '","subscriberPhone":"' + telVal.replace(/"/g, "") + '","motifLabel":"' + motifVal.replace(/"/g, "") + '","severity":"critique","latitude":' + (latVal !== null ? latVal : 'null') + ',"longitude":' + (lonVal !== null ? lonVal : 'null') + ',"source":"win7-hta-sms"}';
    xhr.send(body);
  }

  function loadAlerts() {
    var base = document.getElementById("srvUrl").value.replace(/\\/+$/, "");
    var xhr = getXhr();
    xhr.open("GET", base + "/api/alerts?t=" + new Date().getTime(), true);
    xhr.onreadystatechange = function() {
      if (xhr.readyState === 4) {
        if (xhr.status === 200) {
          var data = eval("(" + xhr.responseText + ")");
          renderRows(data);
          document.getElementById("statusInfo").innerText = "Connecte — " + data.length + " alerte(s)";
        } else {
          document.getElementById("statusInfo").innerText = "Erreur connexion HTTP " + xhr.status;
        }
      }
    };
    xhr.send();
  }

  function updateAlert(id, status) {
    var base = document.getElementById("srvUrl").value.replace(/\\/+$/, "");
    var xhr = getXhr();
    xhr.open("PATCH", base + "/api/alerts/" + id, true);
    xhr.setRequestHeader("Content-Type", "application/json");
    xhr.onreadystatechange = function() {
      if (xhr.readyState === 4) loadAlerts();
    };
    xhr.send('{"status":"' + status + '"}');
  }

  function openMap(lat, lng) {
    var shell = new ActiveXObject("WScript.Shell");
    shell.Run("https://maps.google.com/?q=" + lat + "," + lng);
  }

  function esc(s) {
    if (!s) return "";
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function renderRows(list) {
    var html = "";
    if (!list || list.length === 0) {
      html = '<tr><td colspan="7">Aucune alerte enregistree pour le moment.</td></tr>';
    } else {
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        var gpsHtml = (a.latitude !== null && a.longitude !== null)
          ? '<span class="mono">' + a.latitude.toFixed(5) + ', ' + a.longitude.toFixed(5) + '</span><br/><button class="btn-dark" onclick="openMap(' + a.latitude + ',' + a.longitude + ')">Carte</button>'
          : 'Non active';
        html += '<tr>'
          + '<td class="mono">' + esc((a.createdAt || "").substring(0, 19).replace("T", " ")) + '</td>'
          + '<td class="mono"><b>' + esc(a.invoiceRef) + '</b></td>'
          + '<td>' + esc(a.subscriberName || "Abonne") + '<br/>' + esc(a.address || "-") + '<br/><span class="mono">' + esc(a.subscriberPhone) + '</span></td>'
          + '<td><span class="' + (a.severity === "critique" ? "crit" : "") + '">' + esc(a.motifLabel) + '</span></td>'
          + '<td>' + gpsHtml + '</td>'
          + '<td><b>' + esc(a.status) + '</b></td>'
          + '<td>'
          + '<button class="btn" onclick="updateAlert(\\'' + esc(a.id) + '\\', \\'equipe_envoyee\\')">Equipe</button> '
          + '<button class="btn-green" onclick="updateAlert(\\'' + esc(a.id) + '\\', \\'securisee\\')">Securisee</button>'
          + '</td>'
          + '</tr>';
      }
    }
    document.getElementById("alertsBody").innerHTML = html;
  }

  window.onload = function() {
    loadAlerts();
    window.setInterval(loadAlerts, 5000);
  };
</script>
</body>
</html>
`;
}

function generateAndroidKotlin(serverUrl: string): string {
  return `package com.gazalerte.abonne

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.telephony.SmsManager
import android.widget.Button
import android.widget.EditText
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * Alerte Gaz Abonne - Application Android Native (Kotlin)
 * 1. Scanne le code Data Matrix / QR de reference sur la facture de gaz
 * 2. Active le GPS haute precision
 * 3. Selectionne le motif d'alerte fuite de gaz
 * 4. Envoie un SMS direct aux postes d'astreinte
 *    et synchronise l'alerte vers la console Windows 7 32-bit.
 */
class MainActivity : AppCompatActivity() {

    companion object {
        const val ADMIN_PHONE = "${ADMIN_PHONE}"
        const val SERVER_URL = "${serverUrl}/api/alerts"
        val SIDI_ALI_POLY = arrayOf(
            ${SIDI_ALI_POLYGON.map(([lon, lat]) => `doubleArrayOf(${lon}, ${lat})`).join(',\n            ')}
        )
    }

    private fun extractRefOnly(raw: String): String {
        val m15 = Regex("(?:^|[^\\\\d])(\\\\d{15})(?:[^\\\\d]|$)").find(raw)
        if (m15 != null) return m15.groupValues[1]
        val m279 = Regex("(279\\\\d{12})").find(raw)
        if (m279 != null) return m279.groupValues[1]
        return raw.trim().split(Regex("[|;\\\\s]+")).firstOrNull()?.take(40) ?: ""
    }

    private fun isInsideSidiAli(lat: Double, lon: Double): Boolean {
        if (lat < 35.96888 || lat > 36.15229 || lon < 0.35025 || lon > 0.55608) return false
        var inside = false
        var j = SIDI_ALI_POLY.size - 1
        for (i in SIDI_ALI_POLY.indices) {
            val xi = SIDI_ALI_POLY[i][0]
            val yi = SIDI_ALI_POLY[i][1]
            val xj = SIDI_ALI_POLY[j][0]
            val yj = SIDI_ALI_POLY[j][1]
            if ((yi > lat) != (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) {
                inside = !inside
            }
            j = i
        }
        return inside
    }

    private lateinit var fusedLocationClient: FusedLocationProviderClient
    private lateinit var etInvoiceRef: EditText
    private lateinit var etPhone: EditText
    private lateinit var etNotes: EditText
    private lateinit var tvGpsStatus: TextView
    private lateinit var rgMotifs: RadioGroup

    private var currentLat: Double? = null
    private var currentLng: Double? = null
    private var currentAcc: Float? = null

    private val qrLauncher = registerForActivityResult(ScanContract()) { result ->
        if (result.contents != null) {
            etInvoiceRef.setText(extractRefOnly(result.contents))
            Toast.makeText(this, "Reference facture extraite", Toast.LENGTH_SHORT).show()
        }
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { perms ->
        if (perms[Manifest.permission.ACCESS_FINE_LOCATION] == true) {
            fetchGpsLocation()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        fusedLocationClient = LocationServices.getFusedLocationProviderClient(this)

        // Raccorder aux vues XML de votre layout activity_main.xml :
        // etInvoiceRef, etPhone, etNotes, tvGpsStatus, rgMotifs, btnScanQr, btnGps, btnSendAlert
    }

    private fun startQrScan() {
        val options = ScanOptions().apply {
            setDesiredBarcodeFormats(ScanOptions.DATA_MATRIX, ScanOptions.QR_CODE, ScanOptions.CODE_128)
            setPrompt("Cadrez le code Data Matrix / QR de votre facture de gaz")
            setBeepEnabled(true)
            setOrientationLocked(true)
        }
        qrLauncher.launch(options)
    }

    @SuppressLint("MissingPermission")
    private fun fetchGpsLocation() {
        val fineGranted = ContextCompat.checkSelfPermission(
            this, Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (!fineGranted) {
            permissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.CAMERA,
                    Manifest.permission.SEND_SMS
                )
            )
            return
        }

        tvGpsStatus.text = "Verification de la position a Sidi Ali..."
        fusedLocationClient.getCurrentPosition(Priority.PRIORITY_HIGH_ACCURACY, null)
            .addOnSuccessListener { location ->
                if (location != null && isInsideSidiAli(location.latitude, location.longitude)) {
                    currentLat = location.latitude
                    currentLng = location.longitude
                    currentAcc = location.accuracy
                    tvGpsStatus.text = String.format(
                        "Position validee (Sidi Ali) : %.6f, %.6f (+/- %.0fm)",
                        location.latitude, location.longitude, location.accuracy
                    )
                } else if (location != null) {
                    currentLat = null
                    currentLng = null
                    tvGpsStatus.text = "Hors commune : service reserve a la commune de Sidi Ali (Mostaganem)."
                } else {
                    tvGpsStatus.text = "Position indisponible. Activez le GPS a Sidi Ali."
                }
            }
    }

    private fun sendGasLeakAlert() {
        val invoiceRef = etInvoiceRef.text.toString().trim()
        if (invoiceRef.isEmpty()) {
            Toast.makeText(this, "Veuillez scanner le code de la facture", Toast.LENGTH_LONG).show()
            return
        }
        val lat = currentLat
        val lng = currentLng
        if (lat == null || lng == null || !isInsideSidiAli(lat, lng)) {
            Toast.makeText(this, "Position requise dans la commune de Sidi Ali (Mostaganem)", Toast.LENGTH_LONG).show()
            return
        }

        val selectedId = rgMotifs.checkedRadioButtonId
        val selectedMotif = if (selectedId != -1) {
            findViewById<RadioButton>(selectedId).text.toString()
        } else {
            "Odeur de gaz"
        }

        val dateStr = java.text.SimpleDateFormat("dd/MM/yyyy HH:mm", java.util.Locale.FRANCE)
            .format(java.util.Date())

        val smsBody = buildString {
            appendLine("ALERTE FUITE GAZ")
            appendLine("Ref: $invoiceRef")
            appendLine("Motif: $selectedMotif")
            appendLine("Date: $dateStr")
            append(String.format(java.util.Locale.US, "Position: https://maps.google.com/?q=%.6f,%.6f", lat, lng))
        }

        // 1. Synchronisation vers le serveur administrateur Windows 7
        syncAlertToServer(invoiceRef, selectedMotif, smsBody)

        // 2. Envoi SMS direct vers l'administrateur
        val smsGranted = ContextCompat.checkSelfPermission(
            this, Manifest.permission.SEND_SMS
        ) == PackageManager.PERMISSION_GRANTED

        if (smsGranted) {
            val smsManager = getSystemService(SmsManager::class.java)
            val parts = smsManager.divideMessage(smsBody)
            smsManager.sendMultipartTextMessage(ADMIN_PHONE, null, parts, null, null)
            Toast.makeText(this, "SMS d'alerte envoye", Toast.LENGTH_LONG).show()
        } else {
            val intent = Intent(Intent.ACTION_SENDTO).apply {
                data = Uri.parse("smsto:$ADMIN_PHONE")
                putExtra("sms_body", smsBody)
            }
            startActivity(intent)
        }
    }

    private fun syncAlertToServer(invoiceRef: String, motif: String, smsBody: String) {
        thread {
            try {
                val url = URL(SERVER_URL)
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    setRequestProperty("Content-Type", "application/json")
                    doOutput = true
                }
                val payload = JSONObject().apply {
                    put("invoiceRef", invoiceRef)
                    put("subscriberPhone", etPhone.text.toString().trim())
                    put("motifLabel", motif)
                    put("severity", "critique")
                    put("notes", etNotes.text.toString().trim())
                    put("latitude", currentLat)
                    put("longitude", currentLng)
                    put("accuracy", currentAcc)
                    put("smsTarget", "Astreinte SMS")
                    put("smsBody", smsBody)
                    put("source", "android-native")
                }
                OutputStreamWriter(conn.outputStream).use { it.write(payload.toString()) }
                conn.responseCode
                conn.disconnect()
            } catch (_: Exception) {
                // L'envoi SMS direct reste prioritaire meme sans connexion internet
            }
        }
    }
}
`;
}

function generateAndroidManifest(): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.gazalerte.abonne">

    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.telephony" android:required="true" />

    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.SEND_SMS" />
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="true"
        android:label="GazAlerte Abonne"
        android:supportsRtl="true"
        android:theme="@style/Theme.Material3.DayNight.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:screenOrientation="portrait">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;
}

async function startServer(): Promise<void> {
  ensureDataStore();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Healthcheck
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // SSE stream for real-time Admin Console updates
  app.get('/api/alerts/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // List alerts (newest first)
  app.get('/api/alerts', (_req: Request, res: Response) => {
    const alerts = readAlerts().sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json(alerts);
  });

  // Create new gas leak alert
  app.post('/api/alerts', (req: Request, res: Response) => {
    const body = req.body as Partial<AlertRecord>;
    const invoiceRef = extractInvoiceRef(String(body.invoiceRef ?? ''));
    const motifLabel = String(body.motifLabel ?? '').trim();

    if (!invoiceRef || !motifLabel) {
      res.status(400).json({ error: 'La référence facture et le motif d’alerte sont obligatoires.' });
      return;
    }

    const source = String(body.source ?? 'android-pwa').slice(0, 40);
    const lat = typeof body.latitude === 'number' && Number.isFinite(body.latitude) ? body.latitude : null;
    const lng = typeof body.longitude === 'number' && Number.isFinite(body.longitude) ? body.longitude : null;

    // Contrôle de zone : commune de Sidi Ali (Wilaya de Mostaganem) pour les envois abonnés
    if (source === 'android-pwa' || source === 'android-native') {
      if (lat === null || lng === null || !isInsideSidiAli(lat, lng)) {
        res.status(403).json({
          error: 'Position GPS hors de la commune de Sidi Ali (Wilaya de Mostaganem).',
        });
        return;
      }
    }

    const now = new Date().toISOString();
    const severity = body.severity === 'critique' || body.severity === 'elevee' || body.severity === 'moderee'
      ? body.severity
      : 'elevee';

    const newAlert: AlertRecord = {
      id: `ALT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      createdAt: now,
      updatedAt: now,
      invoiceRef: invoiceRef.slice(0, 120),
      subscriberName: String(body.subscriberName ?? '').trim().slice(0, 120),
      subscriberPhone: String(body.subscriberPhone ?? '').trim().slice(0, 40),
      meterId: String(body.meterId ?? '').trim().slice(0, 80),
      address: String(body.address ?? '').trim().slice(0, 200),
      motifId: String(body.motifId ?? 'autre').trim().slice(0, 60),
      motifLabel: motifLabel.slice(0, 160),
      severity,
      notes: String(body.notes ?? '').trim().slice(0, 500),
      latitude: lat,
      longitude: lng,
      accuracy: typeof body.accuracy === 'number' && Number.isFinite(body.accuracy) ? body.accuracy : null,
      smsTarget: 'Astreinte SMS',
      smsBody: String(body.smsBody ?? '').slice(0, 1000),
      status: 'nouvelle',
      dispatcherNote: '',
      source,
    };

    const alerts = readAlerts();
    alerts.unshift(newAlert);
    writeAlerts(alerts);

    broadcastEvent('alert_created', newAlert);
    res.status(201).json(newAlert);
  });

  // Update alert status / dispatcher note
  app.patch('/api/alerts/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    const body = req.body as Partial<AlertRecord>;
    const alerts = readAlerts();
    const idx = alerts.findIndex((a) => a.id === id);

    if (idx === -1) {
      res.status(404).json({ error: 'Alerte introuvable.' });
      return;
    }

    const validStatuses = ['nouvelle', 'equipe_envoyee', 'securisee', 'cloturee'];
    const nextStatus = typeof body.status === 'string' && validStatuses.includes(body.status)
      ? (body.status as AlertRecord['status'])
      : alerts[idx].status;

    const updated: AlertRecord = {
      ...alerts[idx],
      status: nextStatus,
      dispatcherNote: typeof body.dispatcherNote === 'string'
        ? body.dispatcherNote.slice(0, 500)
        : alerts[idx].dispatcherNote,
      updatedAt: new Date().toISOString(),
    };

    alerts[idx] = updated;
    writeAlerts(alerts);

    broadcastEvent('alert_updated', updated);
    res.json(updated);
  });

  // Delete alert
  app.delete('/api/alerts/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    const alerts = readAlerts();
    const filtered = alerts.filter((a) => a.id !== id);
    if (filtered.length === alerts.length) {
      res.status(404).json({ error: 'Alerte introuvable.' });
      return;
    }
    writeAlerts(filtered);
    broadcastEvent('alert_deleted', { id });
    res.json({ deleted: true, id });
  });

  // Downloadable native Windows 7 32-bit & Android files
  app.get('/api/downloads/win7-python', (req: Request, res: Response) => {
    const baseUrl = resolveBaseUrl(req);
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="GazAlerte_Admin_Win7_32bit.py"');
    res.send(generateWin7PythonScript(baseUrl));
  });

  app.get('/api/downloads/win7-hta', (req: Request, res: Response) => {
    const baseUrl = resolveBaseUrl(req);
    res.setHeader('Content-Type', 'application/hta; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="GazAlerte_Admin_Win7.hta"');
    res.send(generateWin7Hta(baseUrl));
  });

  app.get('/api/downloads/win7-bat', (_req: Request, res: Response) => {
    const batContent = `@echo off
title GazAlerte Admin - Windows 7 32-bit
echo Lancement de la console GazAlerte Admin...
python GazAlerte_Admin_Win7_32bit.py
if errorlevel 1 (
  echo.
  echo Python 3.8 32-bit introuvable. Ouverture de la version autonome HTA...
  start "" mshta.exe "%~dp0GazAlerte_Admin_Win7.hta"
)
`;
    res.setHeader('Content-Type', 'application/x-bat; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Lancer_Admin_Win7.bat"');
    res.send(batContent);
  });

  app.get('/api/downloads/android-html', (_req: Request, res: Response) => {
    const htmlPath = path.join(__dirname, 'public', 'assets', 'aistudio', 'alerte-gaz_17da49c2.html');
    if (!fs.existsSync(htmlPath)) {
      res.status(404).send('Fichier modèle introuvable.');
      return;
    }
    const polyJson = JSON.stringify(SIDI_ALI_POLYGON);
    let html = fs.readFileSync(htmlPath, 'utf-8');
    html = html
      .replace(/var NUM\s*=\s*"[^"]*";/, `var NUM = "${ADMIN_PHONE}";`)
      .replace(/formats:\s*\["qr_code"\]/g, 'formats:["data_matrix","qr_code","code_128"]')
      .replace(
        'r = (r||"").trim().slice(0,80);',
        'var raw=(r||"").trim(); var m15=raw.match(/(?:^|[^\\d])(\\d{15})(?:[^\\d]|$)/)||raw.match(/(279\\d{12})/); r=(m15?m15[1]:raw.split(/[|;\\s\\r\\n]+/)[0]).slice(0,40);'
      )
      .replace(
        'if(!navigator.geolocation){ gpsState(false,"Position indisponible. Vous pouvez continuer sans position."); return; }',
        `var SA_POLY=${polyJson}; function inSidiAli(lat,lon){ if(lat<35.96888||lat>36.15229||lon<0.35025||lon>0.55608)return false; var c=false; for(var i=0,j=SA_POLY.length-1;i<SA_POLY.length;j=i++){ var xi=SA_POLY[i][0],yi=SA_POLY[i][1],xj=SA_POLY[j][0],yj=SA_POLY[j][1]; if((yi>lat)!==(yj>lat)&&lon<(xj-xi)*(lat-yi)/(yj-yi)+xi)c=!c; } return c; } if(!navigator.geolocation){ $("gpsDot").className="dot ko"; $("gpsTxt").textContent="GPS obligatoire (commune de Sidi Ali uniquement)."; $("gpsNext").hidden=true; $("gpsBtn").hidden=false; return; }`
      )
      .replace(
        /st\.lat=p\.coords\.latitude;\s*st\.lon=p\.coords\.longitude;\s*st\.acc=Math\.round\(p\.coords\.accuracy\);\s*gpsState\(true,"Position trouvée \(précision "\+st\.acc\+" m\)"\);/,
        'var la=p.coords.latitude, lo=p.coords.longitude; st.acc=Math.round(p.coords.accuracy); if(inSidiAli(la,lo)){ st.lat=la; st.lon=lo; gpsState(true,"Position validée : Sidi Ali (précision "+st.acc+" m)"); } else { st.lat=st.lon=null; $("gpsDot").className="dot ko"; $("gpsTxt").textContent="Hors commune : service réservé à la commune de Sidi Ali (Mostaganem)."; $("gpsNext").hidden=true; $("gpsBtn").hidden=false; }'
      )
      .replace(
        'gpsState(false,"Position non trouvée. Activez le GPS, puis touchez le bouton bleu. Vous pouvez aussi continuer sans position.");',
        '$("gpsDot").className="dot ko"; $("gpsTxt").textContent="GPS obligatoire : activez la localisation à Sidi Ali puis réessayez."; $("gpsNext").hidden=true; $("gpsBtn").hidden=false;'
      )
      .replace(
        '<p class="note" id="rPos"></p>',
        '<p class="note" id="rPos"></p><div style="margin-top:10px"><label for="telInput" style="display:block;font-size:16px;font-weight:600;margin-bottom:4px">Votre n° de téléphone (inclus dans le SMS) :</label><input id="telInput" type="tel" inputmode="tel" placeholder="Ex : 05XXXXXXXX" style="width:100%;padding:10px;border:2px solid #C9D6E3;border-radius:10px;font-size:18px" /></div>'
      )
      .replace(
        'var st = {ref:"", motif:"", lat:null, lon:null, acc:null, stream:null, raf:0};',
        'var st = {ref:"", tel:"", motif:"", lat:null, lon:null, acc:null, stream:null, raf:0}; try{ var stTel=localStorage.getItem("sender_phone"); if(stTel) st.tel=stTel; }catch(e){} if($("telInput")){ $("telInput").value=st.tel||""; $("telInput").oninput=function(){ st.tel=$("telInput").value.trim(); try{localStorage.setItem("sender_phone",st.tel)}catch(e){} }; }'
      )
      .replace(
        '"Date: "+now();',
        '(st.tel ? "Tel: "+st.tel+"\\n" : "")+"Date: "+now();'
      )
      .replace(
        '$("send").onclick=function(){',
        '$("send").onclick=function(){ if($("telInput")){ st.tel=$("telInput").value.trim(); try{if(st.tel)localStorage.setItem("sender_phone",st.tel)}catch(e){} } if(st.lat===null||st.lon===null||!inSidiAli(st.lat,st.lon)){ alert("Position GPS hors commune de Sidi Ali (Mostaganem)."); show("s2"); return; }'
      );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Alerte_Gaz_Abonne.html"');
    res.send(html);
  });

  app.get('/api/downloads/android-kotlin', (req: Request, res: Response) => {
    const baseUrl = resolveBaseUrl(req);
    const ktPath = path.join(
      __dirname,
      'android-app',
      'app',
      'src',
      'main',
      'java',
      'com',
      'sonelgaz',
      'sidiali',
      'alertegaz',
      'MainActivity.kt'
    );
    if (fs.existsSync(ktPath)) {
      const ktContent = fs
        .readFileSync(ktPath, 'utf-8')
        .replace('BuildConfig.SERVER_URL', `"${baseUrl}/api/alerts"`);
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="MainActivity.kt"');
      res.send(ktContent);
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="MainActivity.kt"');
    res.send(generateAndroidKotlin(baseUrl));
  });

  app.get('/api/downloads/android-manifest', (_req: Request, res: Response) => {
    const manifestPath = path.join(__dirname, 'android-app', 'app', 'src', 'main', 'AndroidManifest.xml');
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="AndroidManifest.xml"');
    if (fs.existsSync(manifestPath)) {
      res.send(fs.readFileSync(manifestPath, 'utf-8'));
      return;
    }
    res.send(generateAndroidManifest());
  });

  app.get('/api/downloads/app-icon', (_req: Request, res: Response) => {
    const iconPath = path.join(__dirname, 'public', 'icons', 'icon-512.png');
    if (!fs.existsSync(iconPath)) {
      res.status(404).send('Icône introuvable.');
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', 'attachment; filename="ic_launcher_alerte_gaz_512.png"');
    res.sendFile(iconPath);
  });

  app.get('/api/downloads/android-github-zip', (req: Request, res: Response) => {
    const baseUrl = resolveBaseUrl(req);
    const pyScript = `
import io, os, sys, zipfile
root = sys.argv[1]
server_url = sys.argv[2] + "/api/alerts"
buf = io.BytesIO()
with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
    wf = os.path.join(root, ".github", "workflows", "build-apk.yml")
    if os.path.isfile(wf):
        zf.write(wf, ".github/workflows/build-apk.yml")
    android_dir = os.path.join(root, "android-app")
    for dirpath, _, filenames in os.walk(android_dir):
        for fn in filenames:
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            if rel == "android-app/app/build.gradle.kts":
                with open(full, "r", encoding="utf-8") as f:
                    txt = f.read()
                import re
                txt = re.sub(r'https?://[^\\s"\\\\]+/api/alerts', server_url, txt)
                zf.writestr(rel, txt.encode("utf-8"))
            else:
                zf.write(full, rel)
    readme = os.path.join(root, "android-app", "README.md")
    if os.path.isfile(readme):
        zf.write(readme, "README.md")
sys.stdout.buffer.write(buf.getvalue())
`;
    try {
      const zipBuffer = execFileSync('python3', ['-c', pyScript, __dirname, baseUrl], {
        maxBuffer: 25 * 1024 * 1024,
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="AlerteGaz_Android_GitHub_APK.zip"');
      res.send(zipBuffer);
    } catch {
      res.status(500).json({ error: 'Impossible de générer l’archive GitHub APK.' });
    }
  });

  // Frontend serving: Vite middleware in dev, dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GazAlerte Dispatch server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
