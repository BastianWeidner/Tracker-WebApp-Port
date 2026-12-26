"""Haltungen je Bewegungsmuster als Funktion des Fortschritts x (0 = Start, 1 = Endstellung).
Daraus werden je Bewegung 5 Schlüsselbilder abgetastet; die Apps interpolieren linear dazwischen und spielen hin und her.
"""
import math
from modell import P, IX, gelenke, d, add, L_OA, L_UA, L_HAND, L_OS, L_US

BODEN = 102.3          # Knöchelhöhe Seitenansicht (Fuß steht auf y = 104)
BODEN_V = 98.5         # Knöchelhöhe Vorder-/Rückansicht
BASIS = dict(hx=55, hy=56.5, t=0, k=0, z=0, o1=180, u1=180, h1=0, o2=180, u2=180, h2=0,
             s1=180, w1=180, f1=90, s2=180, w2=180, f2=90)
SCHLUESSEL = 5


def L(a, b, x):
    return a + (b - a) * x


def winkel_zu(a, b):
    return math.degrees(math.atan2(b[0] - a[0], -(b[1] - a[1])))


def nahe(w, ref):
    while w - ref > 180:
        w -= 360
    while w - ref < -180:
        w += 360
    return w


def ik(basis, ziel, l1, l2, beuge, ref1, ref2):
    """Zwei Glieder von basis zum ziel. beuge +1/-1 wählt die Knickrichtung. Gibt (winkel1, winkel2)."""
    dx, dy = ziel[0] - basis[0], ziel[1] - basis[1]
    D = min(max(math.hypot(dx, dy), 1e-3), l1 + l2 - 1e-3)
    phi = winkel_zu(basis, ziel)
    c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)
    alpha = math.degrees(math.acos(max(-1, min(1, c))))
    w1 = phi + beuge * alpha
    E = (basis[0] + d(w1)[0] * l1, basis[1] + d(w1)[1] * l1)
    w2 = winkel_zu(E, ziel)
    return nahe(w1, ref1), nahe(w2, ref2)


def hal(ansicht="seite", fuss=None, huefte=None, punkt=None, sym=None, arm=(), bein=(), os=1.0, ua1=1.0, af=1.0, **kw):
    """Haltung bauen.
    Kurzschlüssel o,u,h,s,w,f setzen beide Seiten; in vorn/hinten wird Seite 2 gespiegelt (sym).
    fuss=(nr, x): Knöchel nr steht bei x auf dem Boden. huefte=(x, y). punkt=(gelenk, (x, y)) verschiebt die Figur.
    arm/bein: Liste (nr, (x, y), beuge) – Hand (HA) bzw. Knöchel (A) per IK ans Ziel.
    """
    h = dict(BASIS)
    if ansicht != "seite":
        h.update(f1=0, f2=0)
    for kurz in "ouhswf":
        if kurz in kw:
            v = kw.pop(kurz)
            h[kurz + "1"] = v
            h[kurz + "2"] = v
    gesetzt = set(kw)
    h.update(kw)
    if sym if sym is not None else ansicht != "seite":
        for kurz in "ouhsw":
            if kurz + "2" not in gesetzt:
                h[kurz + "2"] = -h[kurz + "1"]
    if huefte:
        h["hx"], h["hy"] = huefte
    x = [float(h[n]) for n in P]
    if os != 1.0 or ua1 != 1.0 or af != 1.0:
        x.append(float(os))
    if ua1 != 1.0 or af != 1.0:
        x.append(float(ua1))
    if af != 1.0:
        x.append(float(af))
    if fuss:
        nr, fx = fuss
        A = gelenke(ansicht, x, os)["A" + str(nr)]
        x[0] += fx - A[0]
        x[1] += (BODEN if ansicht == "seite" else BODEN_V) - A[1]
    if punkt:
        name, (px, py) = punkt
        q = gelenke(ansicht, x, os)[name]
        x[0] += px - q[0]
        x[1] += py - q[1]
    for nr, ziel, beuge in arm:
        g = gelenke(ansicht, x, os)
        oi, ui, hi = IX["o%d" % nr], IX["u%d" % nr], IX["h%d" % nr]
        # Ziel ist die Handmitte: Handgelenk liegt L_HAND davor in Unterarmrichtung; einfache Näherung über die Länge
        a, b = ik(g["S%d" % nr], ziel, L_OA, L_UA + L_HAND, beuge, x[oi], x[ui])
        x[oi], x[ui] = a, b
        x[hi] = 0.0
    for nr, ziel, beuge in bein:
        g = gelenke(ansicht, x, os)
        si, wi = IX["s%d" % nr], IX["w%d" % nr]
        a, b = ik(g["HU%d" % nr], ziel, L_OS * os, L_US, beuge, x[si], x[wi])
        x[si], x[wi] = a, b
    return [round(v, 2) for v in x]


A = {}
WINKEL_IX = [IX[n] for n in P if n not in ("hx", "hy", "z")]


def arch(id, ansicht, fn, szene=(), punkte=(), anker=None, art=None, winkel=None, dauer=2.6, stange=False, anker_b=None,
         schluessel=SCHLUESSEL, zyklisch=False, vorn=False, versatz=None):
    # zyklisch: läuft im Kreis (x = 0..1 immer vorwärts, Bild 1 = Bild 0), statt hin und her
    bilder = [fn(i / (schluessel - 1)) for i in range(schluessel)]
    # Gleiche Länge für alle Schlüsselbilder (Längenfaktoren 18.–20. fehlen, wenn sie 1 sind)
    if id.startswith("m_"):
        n = max(len(b) for b in bilder)
        bilder = [b + [1.0] * (n - len(b)) for b in bilder]
    # Winkel stetig machen: zwischen zwei Schlüsselbildern höchstens 180° Sprung,
    # sonst dreht die lineare Interpolation das Glied einmal im Kreis (z. B. 338° -> 8°).
    for j in WINKEL_IX:
        for i in range(1, len(bilder)):
            bilder[i][j] = round(nahe(bilder[i][j], bilder[i - 1][j]), 2)
    last = {"punkte": list(punkte)}
    if anker is not None:
        last["anker"] = [anker] if isinstance(anker, tuple) else list(anker)
    if anker_b is not None:
        last["anker_b"] = [anker_b] if isinstance(anker_b, tuple) else list(anker_b)
    if art:
        last["art"] = art
    if winkel is not None:
        last["winkel"] = winkel
    if stange:
        last["stange"] = True
    if versatz:
        last["versatz"] = versatz
    if vorn:
        last["vorn"] = True  # Hantelscheibe vor dem Körper zeichnen (Seitenansicht)
    A[id] = dict(ansicht=ansicht, bilder=bilder, szene=list(szene), last=last, dauer=dauer)
    if zyklisch:
        A[id]["zyklisch"] = True


H2 = ("HA1", "HA2")
H1 = ("HA1",)
BANK = lambda x0, x1, y: ("bank", (x0, y), (x1, y))


# ================= Brust =================
def bank(id, neigung):
    # Rückenlage, Kopf links. Neigung > 0 = Schrägbank, < 0 = Negativbank.
    t = -90 + neigung
    hu = (64, 66)
    szene = [("bank", (64 - 34 * math.cos(math.radians(neigung)), 70 - 34 * math.sin(math.radians(neigung))), (72, 70))]
    def fn(x):
        g = gelenke("seite", hal(huefte=hu, t=t))
        s0 = g["S0"]
        # unten: Stange auf der unteren Brust (Richtung Hüfte), oben: über dem Schultergelenk
        ziel = (s0[0] + L(11, 2, x) + neigung * 0.12, s0[1] - L(7, 31, x))
        return hal(huefte=hu, t=t, s=105, w=165, f=95, arm=[(1, ziel, 1), (2, (ziel[0] + 1, ziel[1]), 1)])
    arch(id, "seite", fn, szene=szene, punkte=H2, anker=(98, 30))


bank("bankdruecken", 0)
bank("schraegbank", 32)
bank("negativbank", -14)


def _presse_hebel(t, richtung, hu=(46, 68)):
    """Griffbahn einer Brustpresse: Griff auf einem Kreis um den Drehpunkt (Hebel bleibt gleich lang).
    richtung: Druckrichtung in Grad über der Waagerechten (+ nach oben = Schrägbank, - = Negativ)."""
    s0 = gelenke("seite", hal(huefte=hu, t=t))["S0"]
    a = (s0[0] + 8, s0[1] + 3)
    rw = math.radians(richtung)
    b = (a[0] + 23 * math.cos(rw), a[1] - 23 * math.sin(rw))
    m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    c = math.dist(a, b)
    ux, uy = (b[0] - a[0]) / c, (b[1] - a[1]) / c
    nx, ny = uy, -ux  # Normale zur oberen Seite
    r_ = 40.0
    h = math.sqrt(r_ * r_ - (c / 2) ** 2)
    dp = (round(m[0] + nx * h, 1), round(m[1] + ny * h, 1))
    w0 = math.atan2(a[0] - dp[0], a[1] - dp[1])
    w1 = math.atan2(b[0] - dp[0], b[1] - dp[1])
    def griff(x):
        w = L(w0, w1, x)
        return (dp[0] + r_ * math.sin(w), dp[1] + r_ * math.cos(w))
    return dp, griff


def brustpresse_muster(id, t, richtung):
    hu = (46, 68)
    dp, griff = _presse_hebel(t, richtung, hu)
    def fn(x):
        z = griff(x)
        return hal(huefte=hu, t=t, s=88, w=170, f=95, arm=[(1, z, 1), (2, (z[0] - 1, z[1]), 1)])
    ruecken = (round(38 + 36 * math.sin(math.radians(t)), 1), round(72 - 36 * math.cos(math.radians(t)), 1))
    arch(id, "seite", fn, szene=[BANK(36, 56, 72), ("linie", (38, 72), ruecken, 4, "dunkel")], punkte=H2, anker=dp, art="MASCHINE")


brustpresse_muster("brustpresse", -6, 0)
brustpresse_muster("brustpresse_schraeg", -16, 32)
brustpresse_muster("brustpresse_negativ", -4, -18)


def fliegende(x):
    # Butterfly-Maschine von vorn, sitzend: Arme fast gestreckt auf Schulterhöhe. Sie schwenken von der Seite nach
    # vorn vor die Brust und wirken dabei verkürzt (Faktor = sichtbarer Anteil; < 0 = über die Körpermitte hinaus).
    phi = L(90, -18, x)  # Winkel des Arms zur Blickrichtung, waagerecht gemessen (90 = zur Seite)
    af = math.sin(math.radians(phi))
    beine = abduktor(0.06)
    return hal("vorn", huefte=(60, 72), t=0, s1=beine[IX["s1"]], w1=beine[IX["w1"]], f1=0, o1=92, u1=100,
               os=beine[17], af=af if abs(af) > 0.02 else 0.02)


_SITZ_V0 = [("kasten", (46, 40, 74, 76)), ("linie", (40, 76), (80, 76), 4.6, "dunkel"), ("linie", (60, 76), (60, 104), 2.2)]
# (registriert nach abduktor, siehe unten)


def fliegende_bank(id, neigung):
    # Kurzhantel-Fliegende auf der Bank, von der Seite. Die Arme gehen seitlich weg, darum wirken sie verkürzt:
    # unten neben der Bank kurz, über der Brust in voller Länge.
    t = -90 + neigung
    hu = (64, 66)
    szene = [("bank", (round(64 - 34 * math.cos(math.radians(neigung)), 1), round(70 - 34 * math.sin(math.radians(neigung)), 1)), (72, 70))]
    def fn(x):
        phi = L(102, 4, x)  # Winkel des Arms zur Senkrechten über der Brust, seitlich gemessen
        c = math.cos(math.radians(phi))
        w = (0 if c >= 0 else 180) + neigung * 0.3
        return hal(huefte=hu, t=t, s=105, w=165, f=95, o=w + 6, u=w - 6, af=max(abs(c), 0.22))
    arch(id, "seite", fn, szene=szene, punkte=H2)


fliegende_bank("fliegende_bank", 0)
fliegende_bank("schraegfliegende", 32)


def kabelcross(x):
    return hal("vorn", fuss=(1, 66), o1=L(62, 160, x), u1=L(72, 222, x), s1=176, w1=178)


arch("kabelcross", "vorn", kabelcross, punkte=H2, anker=[(114, 8), (6, 8)])


def liegestuetz(x):
    # Drehung um die Zehen: oben 21°, unten 9° Körperneigung
    n = L(21, 9, x)
    t, s = -90 + n, 90 + n
    p = hal(t=t, s=s, w=s, f=170, punkt=("T1", (104, 103.5)))
    sx = gelenke("seite", p)["S0"][0]
    return hal(t=t, s=s, w=s, f=170, punkt=("T1", (104, 103.5)), arm=[(1, (sx + 1, 103), -1), (2, (sx + 2, 103), -1)])


arch("liegestuetz", "seite", liegestuetz)


def dips(x):
    griff = (58, 46)
    return hal(t=L(8, 24, x), s=166, w=250, f=160, punkt=("S0", (L(58.5, 62, x), L(16, 40, x))),
               arm=[(1, griff, 1), (2, (griff[0] - 1, griff[1]), 1)])


arch("dips", "seite", dips, szene=[("linie", (46, 46), (74, 46), 2.4, "dunkel"), ("linie", (70, 46), (70, 104), 2.2)], punkte=("K1",), anker=(30, 80))


def trizepsdips(x):
    # Hände hinter dem Körper auf der Bankkante, Hüfte sinkt vor der Bank ab, Ellbogen zeigen nach hinten
    griff = (36, 66)
    return hal(t=L(2, 6, x), f=90, punkt=("S0", (L(39, 42, x), L(37, 52, x))),
               arm=[(1, griff, 1), (2, (griff[0] - 1, griff[1]), 1)], bein=[(1, (86, BODEN), 1), (2, (87, BODEN), 1)])


arch("trizepsdips", "seite", trizepsdips, szene=[BANK(16, 38, 68)])


def trizepsmaschine(x):
    # Sitzende Trizepsmaschine (Seated Dip): Rücken am Polster, Griffe neben dem Rumpf. Hände drücken von
    # Brusthöhe (Ellbogen gebeugt, zeigen nach hinten) nach unten bis die Arme neben der Hüfte gestreckt sind.
    hu = (46, 68)
    dp, r_ = (74, 60), 30.0
    w = math.radians(L(-84, -111, x))  # Griff auf dem Kreis um den Hebeldrehpunkt vorn
    z = (dp[0] + r_ * math.sin(w), dp[1] - r_ * math.cos(w))
    return hal(huefte=hu, t=-6, s=88, w=170, f=95, arm=[(1, z, 1), (2, (z[0] - 1, z[1]), 1)])


arch("trizepsmaschine", "seite", trizepsmaschine, szene=[BANK(36, 56, 72), ("linie", (38, 72), (34.2, 36.2), 4, "dunkel")],
     punkte=H2, anker=(74, 60), art="MASCHINE")


# ================= Rücken =================
def kreuzheben(x):
    return hal(fuss=(1, 55), t=L(58, 0, x), s=L(126, 180, x), w=L(208, 180, x), o=180, u=180, o2=181, u2=181)


arch("kreuzheben", "seite", kreuzheben, punkte=H2)


def kreuzheben_kh(x):
    return hal(fuss=(1, 55), t=L(48, 0, x), s=L(130, 180, x), w=L(205, 180, x), o=L(180, 182, x), u=180)


arch("kreuzheben_kh", "seite", kreuzheben_kh, punkte=H2)


def sumo(x):
    return hal("vorn", fuss=(1, 82), t=0, s1=L(122, 150, x), w1=L(196, 168, x),
               arm=[(1, (63, L(88, 66, x)), 1), (2, (57, L(88, 66, x)), -1)])


arch("sumo", "vorn", sumo, punkte=H2)


def rumaenisch(x):
    return hal(fuss=(1, 55), t=L(0, 72, x), s=L(178, 158, x), w=L(180, 186, x), o=180, u=180, o2=181, u2=181)


arch("rumaenisch", "seite", rumaenisch, punkte=H2)


def klimmzug(id, ansicht, breite):
    def fn(x):
        return hal(ansicht, huefte=(60, L(57, 39, x)), s1=172, w1=190, f1=0,
                   arm=[(1, (60 + breite, 2), 1), (2, (60 - breite, 2), -1)])
    arch(id, ansicht, fn, szene=[("linie", (20, 1), (100, 1), 2.0, "dunkel")], punkte=("K1", "K2"), anker=(60, 96))


klimmzug("klimmzug", "hinten", 20)
klimmzug("chinup", "vorn", 10)


def latzug(id, breite, ende=-4):
    def fn(x):
        hy = 56
        g = gelenke("hinten", hal("hinten", huefte=(60, hy)))
        sy = g["S1"][1]
        # Start: Arme fast gestreckt über dem Kopf; Ende: Stange vor dem Kinn, Ellbogen unten seitlich
        y = L(sy - 30.5, sy + ende, x)
        return hal("hinten", huefte=(60, hy), s1=172, w1=180,
                   arm=[(1, (60 + breite, y), 1), (2, (60 - breite, y), -1)])
    arch(id, "hinten", fn, punkte=H2, anker=(60, -6), stange=True)




def latzug_seite(x, ende=6):
    # Von der Seite, sitzend, Oberschenkel unter der Knierolle: Hände von gestreckt über dem Kopf
    # vor dem Gesicht vorbei bis zur oberen Brust, Ellbogen nach unten und leicht nach hinten
    hu = (44, 74)
    t = L(-2, -14, x)
    g = gelenke("seite", hal(huefte=hu, t=t))
    s0 = g["S0"]
    hand = (L(s0[0] + 5, s0[0] + 10, x), L(s0[1] - 31, s0[1] + ende, x))
    return hal(huefte=hu, t=t, s=88, w=178, f=95, arm=[(1, hand, 1), (2, (hand[0] - 0.5, hand[1]), 1)])


_LATZUG_SZENE = [BANK(34, 56, 78), ("linie", (56, 104), (56, 64), 2.2), ("linie", (54, 66), (62, 66), 4, "dunkel")]
arch("latzug", "seite", latzug_seite, szene=_LATZUG_SZENE, punkte=H2, anker=(56, -6), stange=True)
arch("latzugeng", "seite", lambda x: latzug_seite(x, 9), szene=_LATZUG_SZENE, punkte=H2, anker=(56, -6), stange=True)


def rudern(id, t0, art=None):
    def fn(x):
        p = hal(fuss=(1, 52), t=t0, s=160, w=198)
        g = gelenke("seite", p)
        s0 = g["S0"]
        hand = (L(s0[0] + 2, g["H"][0] + 13, x), L(s0[1] + 29, g["H"][1] + 4, x))
        return hal(fuss=(1, 52), t=t0, s=160, w=198, arm=[(1, hand, 1), (2, (hand[0] - 1, hand[1]), 1)])
    arch(id, "seite", fn, punkte=H2, art=art)


rudern("rudern", 68)
rudern("pendlay", 84)
rudern("tbar", 50, art="LH")


def einarm(x):
    p = hal(huefte=(40, 57), t=86, s1=180, w1=180, s2=92, w2=-90, f2=180)
    g = gelenke("seite", p)
    s0 = g["S0"]
    hand = (L(s0[0], g["H"][0] + 14, x), L(s0[1] + 29, g["H"][1] - 1, x))
    return hal(huefte=(40, 57), t=86, s1=178, w1=178, s2=92, w2=-90, f2=180, o2=180, u2=180,
               arm=[(1, hand, 1), (2, (s0[0] + 2, 67), 1)])


arch("einarm", "seite", einarm, szene=[BANK(36, 80, 69)], punkte=H1)


def kabelrudern(id, liegen=False):
    def fn(x):
        hu = (40, 80)
        t = L(14, -8, x)
        g = gelenke("seite", hal(huefte=hu, t=t))
        s0 = g["S0"]
        hand = (L(s0[0] + 29, g["H"][0] + 10, x), L(s0[1] + 6, g["H"][1] - 8, x))
        return hal(huefte=hu, t=t, s=96, w=104, f=10, arm=[(1, hand, 1), (2, (hand[0] - 1, hand[1]), 1)])
    arch(id, "seite", fn, szene=[BANK(30, 50, 84), ("linie", (86, 84), (90, 104), 3, "dunkel")], punkte=H2, anker=(108, 76))


kabelrudern("kabelrudern")


def brustgestuetzt(x):
    t = 48
    p = hal(t=t, s=172, w=190, fuss=(1, 46))
    g = gelenke("seite", p)
    s0 = g["S0"]
    hand = (L(s0[0] + 1, s0[0] - 6, x), L(s0[1] + 29, s0[1] + 13, x))
    return hal(t=t, s=172, w=190, fuss=(1, 46), arm=[(1, hand, 1), (2, (hand[0] - 1, hand[1]), 1)])


arch("brustgestuetzt", "seite", brustgestuetzt, szene=[("bank", (50, 66), (74, 40))], punkte=H2, anker=(92, 50), vorn=True)


def pullover(x):
    hu = (70, 68)
    t = -90
    g = gelenke("seite", hal(huefte=hu, t=t))
    s0 = g["S0"]
    w = L(-100, -5, x)
    hand = (s0[0] + math.sin(math.radians(w)) * 30, s0[1] - math.cos(math.radians(w)) * 30)
    return hal(huefte=hu, t=t, s=102, w=170, f=95, arm=[(1, hand, 1), (2, (hand[0] + 0.5, hand[1]), 1)])


arch("pullover", "seite", pullover, szene=[BANK(34, 76, 72)], punkte=H2)


def pullover_kabel(x):
    w = L(40, 168, x)
    return hal(fuss=(1, 52), t=14, s=172, w=186, o=w, u=w + 4)


arch("pullover_kabel", "seite", pullover_kabel, punkte=H2, anker=(104, 8), stange=False)


def shrugs(x):
    return hal("vorn", fuss=(1, 66), z=L(0, 6.5, x), o1=172, u1=176, s1=177, w1=180)


arch("shrugs", "vorn", shrugs, punkte=H2, anker=(60, 104))


def facepull(x):
    hand = (L(92, 66, x), L(30, 24, x))
    return hal(fuss=(1, 46), t=-4, s1=172, w1=186, s2=196, w2=180,
               arm=[(1, hand, 1), (2, (hand[0] - 1, hand[1]), 1)])


arch("facepull", "seite", facepull, punkte=H2, anker=(110, 28))


def hyperext(x):
    # Römischer Stuhl 45°: Beine schräg nach hinten unten, Oberkörper vom Hängen bis in die Linie der Beine
    return hal(t=L(160, 45, x), s=225, w=225, f=135, o=L(175, 140, x), u=L(175, 140, x), punkt=("H", (56, 44)))


_hx = gelenke("seite", hyperext(0))
_fp = [(round(_hx[n][0] + 1.6, 1), round(_hx[n][1] + 2.2, 1)) for n in ("F1", "T1")]
_fr = [(round(_hx["A1"][0] + 3.4, 1), round(_hx["A1"][1] - 2.6, 1))]  # Fersenpolster hinter dem Knöchel
arch("hyperext", "seite", hyperext, szene=[("linie", (54, 54), (62, 46), 4.2, "dunkel"), ("linie", (56, 52), (40, 104), 2.2),
     ("linie", _fp[0], _fp[1], 3.2, "dunkel"), ("linie", (_fp[0][0] + 2, _fp[0][1] + 1), (40, 104), 2.0)])


def rueckenstrecker_ma(x):
    # Rückenstrecker-Maschine sitzend: Polster am oberen Rücken, Oberkörper aus der Vorbeuge zurück bis knapp hinter
    # die Senkrechte. Arme vor der Brust verschränkt, Füße auf der Stütze.
    t = L(42, -10, x)
    return hal(huefte=(46, 68), t=t, s=82, w=172, f=95, o=t + 165, u=t + 25)


arch("rueckenstrecker_ma", "seite", rueckenstrecker_ma, punkte=("NACKEN",), anker=(40, 72), art="MASCHINE",
     szene=[BANK(36, 58, 72)])


def goodmorning(x):
    return hal(fuss=(1, 55), t=L(0, 78, x), s=L(176, 164, x), w=184, o=205 + L(0, 78, x) * 1.0, u=L(25, 103, x))


arch("goodmorning", "seite", goodmorning, punkte=("NACKEN",))


# ================= Schultern =================
def schulterdruecken(x):
    hy = 55
    g = gelenke("vorn", hal("vorn", huefte=(60, hy)))
    s0 = g["S0"]
    y = L(s0[1] - 3, s0[1] - 31, x)
    return hal("vorn", huefte=(60, hy), s1=178, w1=180, arm=[(1, (60 + 15, y), 1), (2, (60 - 15, y), -1)])


arch("schulterdruecken", "vorn", schulterdruecken, punkte=H2, anker=[(96, 60), (24, 60)])


def arnold(x):
    # Start: Hanteln vor dem Gesicht, Ellbogen vorn unten. Dann drehen die Ellbogen zur Seite (bis 40 %),
    # danach Drücken wie beim Schulterdrücken.
    hy = 55
    if x >= 0.4:
        p = schulterdruecken((x - 0.4) / 0.6)
        return p
    q = schulterdruecken(0)
    f = x / 0.4
    f = f * f * (3 - 2 * f)
    o1 = L(196, q[IX["o1"]], f)
    u1 = L(352, nahe(q[IX["u1"]], 352), f)
    return hal("vorn", huefte=(60, hy), s1=178, w1=180, o1=o1, u1=u1)


arch("arnold", "vorn", arnold, punkte=H2)


def pushpress(x):
    k = math.sin(math.pi * min(1, x * 1.6)) if x < 0.62 else 0
    p = hal("vorn", fuss=(1, 66), s1=L(176, 164, k), w1=L(180, 190, k))
    g = gelenke("vorn", p)
    s0 = g["S0"]
    y = L(s0[1] - 3, s0[1] - 31, x)
    return hal("vorn", fuss=(1, 66), s1=L(176, 164, k), w1=L(180, 190, k), arm=[(1, (75, y), 1), (2, (45, y), -1)])


arch("pushpress", "vorn", pushpress, punkte=H2)


def seitheben(x):
    return hal("vorn", fuss=(1, 66), o1=L(168, 88, x), u1=L(172, 95, x), s1=176, w1=178)


arch("seitheben", "vorn", seitheben, punkte=H2, anker=[(48, 102), (72, 102)])


def frontheben(x):
    return hal(fuss=(1, 52), o1=L(184, 84, x), u1=L(184, 82, x), o2=L(182, 86, x), u2=L(182, 84, x))


arch("frontheben", "seite", frontheben, punkte=H2, anker=(40, 102))


def reversefly(x):
    # Von hinten: Arme leicht gebeugt, aus dem Hängen vor dem Körper bis auf Schulterhöhe zur Seite
    # (vorgebeugt mit Kurzhanteln, am Kabel oder an der Reverse-Butterfly-Maschine)
    o = L(162, 90, x)
    return hal("hinten", fuss=(1, 66), s1=176, w1=178, o1=o, u1=o + 8)


arch("reversefly", "hinten", reversefly, punkte=H2, anker=[(16, 20), (104, 20)])


def aufrechtrudern(x):
    # Ellbogen führen nach außen oben bis über Schulterhöhe, die Hände bleiben nah am Körper (senkrechte Stangenbahn)
    o = L(176, 80, x)
    sx = 70.0  # Schulter x
    hx = 68.5
    v = (sx + L_OA * math.sin(math.radians(o)) - hx) / (L_UA + L_HAND)
    u = 180 + math.degrees(math.asin(max(-1, min(1, v))))
    return hal("vorn", fuss=(1, 66), s1=176, w1=178, o1=o, u1=u)


arch("aufrechtrudern", "vorn", aufrechtrudern, punkte=H2, anker=(60, 102))


# ================= Arme =================
def bizepscurl(x):
    return hal(fuss=(1, 52), o1=L(184, 176, x), u1=L(184, 28, x), o2=L(180, 172, x), u2=L(180, 24, x))


arch("bizepscurl", "seite", bizepscurl, punkte=H2, anker=(76, 102))


def scottcurl(x):
    return hal(huefte=(44, 70), t=14, s=94, w=180, f=90, o=146, u=L(140, 18, x))


_g = gelenke("seite", scottcurl(0))
_pad = lambda p: (p[0] - 3.4, p[1] + 5.0)
arch("scottcurl", "seite", scottcurl, szene=[BANK(34, 52, 74), ("linie", _pad(_g["S1"]), _pad(_g["E1"]), 4.6, "dunkel"), ("linie", (_g["E1"][0] - 4, _g["E1"][1] + 4), (_g["E1"][0] - 4, 104), 2.2)], punkte=H2, anker=(80, 50))


def konzentration(x):
    return hal(huefte=(40, 72), t=34, s1=86, w1=180, s2=70, w2=170, f=90, o1=176, u1=L(174, 40, x), o2=150, u2=150)


arch("konzentration", "seite", konzentration, szene=[BANK(28, 50, 76)], punkte=H1)


def schraegcurl(x):
    return hal(huefte=(52, 70), t=-34, s=90, w=180, f=90, o=188, u=L(188, 36, x))


arch("schraegcurl", "seite", schraegcurl, szene=[BANK(42, 62, 74), ("linie", (44, 72), (28, 46), 4.6, "dunkel")], punkte=H2)


def trizepsdruecken(x):
    return hal(fuss=(1, 50), t=12, s=176, w=184, o=172, u=L(62, 172, x))


arch("trizepsdruecken", "seite", trizepsdruecken, punkte=H2, anker=(76, 4))


def stirndruecken(x):
    hu = (66, 66)
    return hal(huefte=hu, t=-90, s=105, w=165, f=95, o=-12, u=L(-132, -10, x))


arch("stirndruecken", "seite", stirndruecken, szene=[BANK(30, 74, 70)], punkte=H2)


def trizepsueberkopf(x):
    return hal(fuss=(1, 52), t=-3, o=-8, u=L(-172, -6, x))


arch("trizepsueberkopf", "seite", trizepsueberkopf, punkte=H2, anker=(30, 100))


def kickback(x):
    return hal(fuss=(1, 52), t=72, s1=168, w1=192, s2=196, w2=196, o1=262, u1=L(178, 262, x), o2=140, u2=150)


_kb = gelenke("seite", kickback(0))["HA2"]
arch("kickback", "seite", kickback, szene=[BANK(round(_kb[0] - 12, 1), round(_kb[0] + 6, 1), round(_kb[1] + 2, 1))], punkte=H1, anker=(94, 100))


def handgelenk(x):
    return hal(huefte=(40, 72), t=22, s=86, w=180, f=90, o=170, u=92, h=L(48, -42, x))


arch("handgelenk", "seite", handgelenk, szene=[BANK(28, 50, 76)], punkte=H2)


def farmer(x):
    return hal(huefte=(55, 57.3), s1=L(158, 200, x), w1=L(172, 214, x), s2=L(200, 158, x), w2=L(214, 172, x),
               f1=90, f2=90, o=180, u=180)


arch("farmer", "seite", farmer, punkte=H2)


# ================= Beine =================
def kniebeuge(x):
    t = L(0, 42, x)
    return hal(fuss=(1, 55), t=t, s=L(180, 97, x), w=L(180, 205, x), o=200 + t, u=25 + t)


arch("kniebeuge", "seite", kniebeuge, punkte=("NACKEN",))


def kniebeuge_kh(x):
    return hal(fuss=(1, 55), t=L(0, 30, x), s=L(180, 97, x), w=L(180, 208, x), o=180, u=180)


arch("kniebeuge_kh", "seite", kniebeuge_kh, punkte=H2)


def frontkniebeuge(x):
    t = L(0, 22, x)
    p = hal(fuss=(1, 55), t=t, s=L(180, 95, x), w=L(180, 214, x))
    g = gelenke("seite", p)
    s0 = g["S0"]
    d_ = d(t + 90)
    # Frontgriff: Stange liegt vorn auf den Schultern, Oberarme zeigen waagerecht nach vorn (Ellbogen hoch),
    # die Hände halten die Stange locker neben dem Hals
    # Der Unterarm zeigt nach hinten zur Halsmitte und wirkt von der Seite darum kürzer (Faktor 0,6)
    o = t + 70
    return hal(fuss=(1, 55), t=t, s=L(180, 95, x), w=L(180, 214, x), o=o, u=o + 185, h1=-40, ua1=0.6)


arch("frontkniebeuge", "seite", frontkniebeuge, punkte=H1)


def goblet(x):
    t = L(0, 26, x)
    p = hal(fuss=(1, 55), t=t, s=L(180, 95, x), w=L(180, 212, x))
    g = gelenke("seite", p)
    hand = g["BRUST"]
    hand = (hand[0] + 3, hand[1] - 1)
    return hal(fuss=(1, 55), t=t, s=L(180, 95, x), w=L(180, 212, x), arm=[(1, hand, 1), (2, (hand[0] - 0.5, hand[1]), 1)])


arch("goblet", "seite", goblet, punkte=("HA1",))


def hackenschmidt(x):
    return hal(fuss=(1, 62), t=L(-12, -2, x), s=L(176, 92, x), w=L(176, 202, x), o=200, u=25)


arch("hackenschmidt", "seite", hackenschmidt, punkte=("NACKEN",), art="POLSTER", szene=[("linie", (34, 104), (50, 10), 2.2), ("linie", (56, 103), (76, 103), 2.6, "dunkel")])


def bulgarisch_hack(x):
    # Bulgarian Hack Squat: Ausfallschritt an der Hackenschmidt-Maschine. Rücken am schrägen Schlitten, Schultern unter
    # den Polstern, vorderer Fuß weit vorn auf der Fußplatte, das hintere Knie sinkt Richtung Boden.
    t = L(-30, -22, x)
    hu = (L(48, 44, x), L(66, 81, x))
    return hal(huefte=hu, t=t, o=t + 200, u=t + 30, f1=90, f2=L(140, 160, x),
               bein=[(1, (74, 101.3), -1), (2, (L(26, 24, x), 100.5), -1)])

arch("bulgarisch_hack", "seite", bulgarisch_hack, punkte=("NACKEN",), art="POLSTER",
     szene=[("linie", (48, 86), (16, 20), 3.0), ("linie", (44, 86), (44, 104), 2.2), ("linie", (64, 103), (88, 103), 2.6, "dunkel")])


def _presse_sitz(hu=(40, 76), t=-58):
    dt = d(t)
    hinten = (dt[1] * 6, -dt[0] * 6)  # zur Rückenseite
    a = (hu[0] + hinten[0] - dt[0] * 3, hu[1] + hinten[1] - dt[1] * 3)
    b = (hu[0] + hinten[0] + dt[0] * 33, hu[1] + hinten[1] + dt[1] * 33)
    r = lambda p: (round(p[0], 1), round(p[1], 1))
    return [("linie", r(a), r(b), 4.6, "dunkel"), ("linie", r(a), (a[0] + 12, a[1] - 2), 4.6, "dunkel"),
            ("linie", (round(a[0] + 2, 1), round(a[1], 1)), (round(a[0] + 2, 1), 104), 2.2), ("linie", r(b), (round(b[0], 1), 104), 2.2)]


def beinpresse(x):
    hu = (40, 76)
    ziel = (L(56, 76, x), L(52, 34, x))
    return hal(huefte=hu, t=-58, o=150, u=150, f=-49, bein=[(1, ziel, -1), (2, (ziel[0] - 1, ziel[1] + 1), -1)])


arch("beinpresse", "seite", beinpresse, szene=_presse_sitz() + [("linie", (50, 66), (92, 18), 1.6)],
     punkte=("A1",), art="PLATTE", winkel=41, versatz=3.2)


def ausfallschritt(x):
    hy = L(56.9, 68, x)
    return hal(huefte=(56, hy), t=L(0, 4, x), f1=90, f2=L(110, 128, x), o=180, u=180,
               bein=[(1, (70, BODEN), -1), (2, (38, BODEN - L(0, 3, x)), -1)])


arch("ausfallschritt", "seite", ausfallschritt, punkte=H2)


def bulgarisch(x):
    hy = L(60, 74, x)
    return hal(huefte=(54, hy), t=L(4, 14, x), f1=90, f2=200, o=180, u=180,
               bein=[(1, (66, BODEN), -1), (2, (28, 74), -1)])


arch("bulgarisch", "seite", bulgarisch, szene=[BANK(18, 34, 78)], punkte=H2)


def stepup(x):
    return hal(huefte=(L(54, 64, x), L(56, 37, x)), t=L(10, 0, x), f=90, o=180, u=180,
               bein=[(1, (68, 80.3), -1), (2, (L(46, 62, x), L(BODEN, 80.3, x * x)), -1)])


arch("stepup", "seite", stepup, szene=[("kasten", (56, 82, 84, 104))], punkte=H2)


def beinstrecker(x):
    return hal(huefte=(42, 64), t=-12, o=150, u=150, s=90, w=L(180, 95, x), f=L(90, 10, x))


arch("beinstrecker", "seite", beinstrecker, szene=[BANK(34, 58, 70), ("linie", (34, 70), (28, 34), 4, "dunkel")], punkte=("A1",), anker=(64, 66))


def beincurl(x):
    return hal(huefte=(48, 66), t=90, k=-20, o1=210, u1=220, o2=210, u2=220, s=-90, w=L(-90, 18, x), f=L(180, 100, x))


arch("beincurl", "seite", beincurl, szene=[("linie", (14, 70), (82, 70), 4.6, "dunkel"), ("linie", (48, 70), (48, 104), 2.2)], punkte=("A1",), anker=(25, 64))


def beincurlsitz(x):
    return hal(huefte=(42, 64), t=-10, o=150, u=150, s=90, w=L(92, 196, x), f=L(10, 100, x))


arch("beincurlsitz", "seite", beincurlsitz, szene=[BANK(34, 58, 70), ("linie", (34, 70), (28, 34), 4, "dunkel")], punkte=("A1",), anker=(64, 66))


def hipthrust(id, schulter_y, lh=True):
    def fn(x):
        t = L(-58, -92, x) if schulter_y < 90 else L(-91, -118, x)
        return hal(t=t, f=90, o=88, u=92, punkt=("S0", (32, schulter_y)),
                   bein=[(1, (80, BODEN), -1), (2, (80, BODEN), -1)])
    szene = [BANK(14, 34, schulter_y + 5)] if schulter_y < 90 else []
    arch(id, "seite", fn, szene=szene, punkte=("BECKEN",), anker=(54, 104), vorn=not schulter_y < 90)


hipthrust("hipthrust", 70)
hipthrust("glutebridge", 96)


def kickbackbein(x):
    return hal(fuss=(2, 52), t=24, s2=180, w2=180, s1=L(178, 236, x), w1=L(186, 226, x), f1=L(90, 140, x),
               arm=[(1, (76, 56), 1), (2, (76, 56), 1)])


arch("kickbackbein", "seite", kickbackbein, szene=[("linie", (78, 40), (78, 104), 2.6, "dunkel")], punkte=("A1",), anker=(102, 100))


def abduktor(x, rein=False):
    # Sitzend, von vorn: Oberschenkel zeigen zum Betrachter (verkürzt), Unterschenkel hängen zur Fußstütze.
    # Abduktoren: Knie drücken die Polster außen auseinander. Adduktoren: Knie drücken die Polster innen zusammen.
    a = L(8, 42, x) if not rein else L(42, 8, x)  # Spreizwinkel der Oberschenkel in der Waagerechten
    # Knie und Fuß bleiben senkrecht übereinander: der ganze Unterschenkel schiebt mit dem Knie die Platte
    dx, dy = 23 * math.sin(math.radians(a)), 4.0  # sichtbarer Teil des Oberschenkels
    os = math.hypot(dx, dy) / 23
    s1 = winkel_zu((0, 0), (dx, dy))
    return hal("vorn", huefte=(60, 72), t=0, s1=s1, w1=180, o1=150, u1=176, os=os, f1=0)


_SITZ_V = [("kasten", (46, 40, 74, 76)), ("linie", (40, 76), (80, 76), 4.6, "dunkel"), ("linie", (60, 76), (60, 104), 2.2)]
arch("abduktor", "vorn", abduktor, szene=_SITZ_V, punkte=("KA1", "KA2"), art="PLATTE", winkel=90, versatz=0.6)
arch("adduktor", "vorn", lambda x: abduktor(x, True), szene=_SITZ_V, punkte=("KI1", "KI2"), art="PLATTE", winkel=90)
arch("fliegende", "vorn", fliegende, szene=_SITZ_V0, punkte=H2, anker=[(70, 22), (50, 22)], art="MASCHINE")


def wadenstehend(x):
    return hal(t=0, f=L(90, 128, x), o=200, u=25, punkt=("T1", (62, BODEN)))


arch("wadenstehend", "seite", wadenstehend, szene=[("kasten", (50, 102, 74, 104))], punkte=("NACKEN",), anker=(28, 40))


def wadenstehend_kh(x):
    return hal(t=0, f=L(90, 128, x), o=180, u=180, punkt=("T1", (62, BODEN)))


arch("wadenstehend_kh", "seite", wadenstehend_kh, punkte=H2)


def wadensitzend(x):
    p0 = hal(t=4, s=90, w=180, o=170, u=110, f=90, punkt=("T1", (68, BODEN)))
    g0 = gelenke("seite", p0)
    zeh = g0["T1"]
    f = L(90, 126, x)
    ank = (zeh[0] - d(f)[0] * 8, zeh[1] - d(f)[1] * 8)
    return hal(huefte=(p0[0], 73.0), t=4, o=170, u=110, f=f, bein=[(1, ank, -1), (2, (ank[0] - 0.5, ank[1]), -1)])


arch("wadensitzend", "seite", wadensitzend, szene=[BANK(30, 52, 80)], punkte=("K1",), art="POLSTER")


def wadenpresse(x):
    return hal(huefte=(40, 76), t=-58, o=150, u=150, s=58, w=52, f=L(-46, 4, x))


arch("wadenpresse", "seite", wadenpresse, szene=_presse_sitz() + [("linie", (50, 66), (92, 18), 1.6)], punkte=("T1",), art="PLATTE", winkel=40)


def kbswing(x):
    t = L(64, -2, x)
    w = L(205, 80, x)
    return hal(fuss=(1, 52), t=t, s=L(140, 180, x), w=L(204, 180, x), o=w, u=w)


arch("kbswing", "seite", kbswing, punkte=H2)


# ================= Rumpf =================
def crunch(x):
    t = L(-88, -52, x)
    return hal(t=t, k=L(0, 10, x), o=t + 150, u=t - 30, punkt=("H", (54, 97.5)), bein=[(1, (78, BODEN), -1), (2, (78, BODEN), -1)], f=90)


arch("crunch", "seite", crunch)


def kabelcrunch(x):
    t = L(20, 96, x)
    return hal(huefte=(50, 79), t=t, k=L(10, 30, x), s=180, w=270, f=268, o=t + 180 - 30, u=t + 10)


arch("kabelcrunch", "seite", kabelcrunch, punkte=("HA1",), anker=(80, 4))


def beinheben(x):
    p = hal(o=-4, u=-4, s=L(162, 84, x), w=L(212, 88, x), f=L(130, 40, x), t=L(0, -10, x), punkt=("HA1", (60, -2)))
    return p


arch("beinheben", "seite", beinheben, szene=[("linie", (34, -2), (88, -2), 2.0, "dunkel")])


def plank(x):
    # Körper als Linie auf Zehen und Unterarmen: Neigung so, dass der Ellbogen senkrecht unter der Schulter am Boden liegt
    def schulter_y(n):
        p = hal(t=-90 + n, s=90 + n, w=90 + n, f=170, k=10, o=180, u=270, punkt=("T1", (104, 103.5)))
        return gelenke("seite", p)["E1"][1]
    lo, hi = 2.0, 30.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if schulter_y(mid) > 101.2:
            lo = mid
        else:
            hi = mid
    n = (lo + hi) / 2
    return hal(t=-90 + n, s=90 + n, w=90 + n, f=170, k=L(6, 12, x), o=180, u=270, punkt=("T1", (104, 103.5)))


arch("plank", "seite", plank, dauer=3.6)


def russian(x):
    return hal(huefte=(56, 96), t=-40, k=10, s=56, w=118, f=170, o=L(100, 150, x), u=L(90, 150, x), o2=L(150, 100, x), u2=L(150, 90, x))


arch("russian", "seite", russian, punkte=H2)


def abroller(x):
    t = L(40, 82, x)
    return hal(t=t, s=L(150, 104, x), w=270, f=268, punkt=("K1", (48, 101.5)),
               arm=[(1, (L(66, 94, x), 97.4), 1), (2, (L(66, 94, x), 97.4), 1)])


arch("abroller", "seite", abroller, punkte=("HA1",), art="ROLLE")


def woodchop(x):
    return hal("vorn", fuss=(1, 68), sym=False, o1=L(40, 206, x), u1=L(40, 206, x), o2=L(60, 196, x), u2=L(48, 186, x),
               s1=176, w1=178, s2=-170, w2=-176)


arch("woodchop", "vorn", woodchop, punkte=("HA1",), anker=(110, 6))


# ================= Ausdauer =================
def laufen(x):
    return hal(huefte=(55, 58), t=10, s1=L(148, 214, x), w1=L(196, 250, x), s2=L(214, 148, x), w2=L(250, 196, x),
               f1=L(80, 150, x), f2=L(150, 80, x), o1=L(140, 214, x), u1=L(70, 140, x), o2=L(214, 140, x), u2=L(140, 70, x))


arch("laufen", "seite", laufen, dauer=1.0)


def radfahren(x):
    hu = (44, 53)
    pedal = (58, 88)
    w = L(0, 360, x)
    p1 = (pedal[0] + 8 * math.sin(math.radians(w)), pedal[1] - 8 * math.cos(math.radians(w)))
    p2 = (pedal[0] - 8 * math.sin(math.radians(w)), pedal[1] + 8 * math.cos(math.radians(w)))
    return hal(huefte=hu, t=20, f=100, arm=[(1, (79, 42), -1), (2, (79, 42), -1)], bein=[(1, p1, -1), (2, p2, -1)])


arch("radfahren", "seite", radfahren, dauer=0.55, schluessel=13, zyklisch=True,
     szene=[("linie", (38, 57), (50, 57), 3.4, "dunkel"), ("linie", (44, 58), (48, 104), 2.6, "dunkel"), ("linie", (86, 104), (80, 42), 2.6, "dunkel"),
            ("linie", (76, 42), (84, 42), 3, "dunkel"), ("linie", (47, 92), (58, 88), 2.2, "dunkel"), ("linie", (36, 104), (92, 104), 3, "dunkel")])


def rudergeraet(x):
    # 0 = Auslage (Knie gebeugt, Arme lang), 1 = Endzug
    sitz = (L(52, 34, x), 90)
    t = L(28, -18, x)
    p = hal(huefte=sitz, t=t)
    g = gelenke("seite", p)
    s0 = g["S0"]
    hand = (L(s0[0] + 29, g["H"][0] + 12, x), L(s0[1] + 6, g["H"][1] - 10, x))
    return hal(huefte=sitz, t=t, f=60, arm=[(1, hand, 1), (2, (hand[0] - 1, hand[1]), 1)],
               bein=[(1, (78, 94), -1), (2, (78, 94), -1)])


arch("rudergeraet", "seite", rudergeraet, szene=[("linie", (16, 96), (96, 96), 2.6, "dunkel"), ("linie", (80, 88), (80, 100), 3, "dunkel")], punkte=H2, anker=(100, 82), art="KABEL")


def crosstrainer(x):
    return hal(huefte=(52, 46), t=4, f=90, arm=[(1, (L(66, 78, x), 52), -1), (2, (L(78, 66, x), 52), -1)],
               bein=[(1, (L(46, 66, x), L(88, 84, x)), -1), (2, (L(66, 46, x), L(84, 88, x)), -1)])


arch("crosstrainer", "seite", crosstrainer, dauer=1.4, szene=[("linie", (40, 92), (82, 92), 2.6, "dunkel"), ("linie", (86, 30), (90, 104), 2.6, "dunkel")])


def seilspringen(x):
    hop = math.sin(math.pi * x) * 3
    return hal("vorn", huefte=(60, 57 - hop), s1=176, w1=180, o1=160, u1=110, f1=0)


arch("seilspringen", "vorn", seilspringen, dauer=0.8, punkte=H2, art="SEIL", anker=(60, -6), anker_b=(60, 112))


# ================= Ergänzungen für Import-Übungen =================
def katana(x):
    # Katana Extension von hinten: Oberarm bleibt immer waagerecht in Linie mit den Schultern. Start mit der Hand am Kopf
    # (Unterarm über den Oberarm nach hinten gefaltet, „Katana vom Rücken ziehen“), dann streckt der Arm ganz zur Seite aus.
    # Das Kabel kommt von der Gegenseite aus etwa 1 m Höhe.
    return hal("hinten", fuss=(1, 66), s1=176, w1=178, o1=90, u1=L(-84, 90, x), o2=176, u2=178)


arch("katana", "hinten", katana, punkte=H1, anker=(10, 50), art="KABEL")


def rotatoren(x):
    # Außenrotation am Kabel von vorn: Ellbogen am Körper, Unterarm waagerecht, dreht von vor dem Bauch nach außen
    phi = L(-62, 72, x)  # Drehwinkel des Unterarms in der Waagerechten (0 = nach vorn)
    dx, dy = 14 * math.sin(math.radians(phi)), 2.5
    u = winkel_zu((0, 0), (dx, dy))
    return hal("vorn", fuss=(1, 66), s1=176, w1=178, o1=176, u1=u, h1=0, o2=-176, u2=-178, ua1=math.hypot(dx, dy) / 14)


arch("rotatoren", "vorn", rotatoren, punkte=H1, anker=(10, 52), art="KABEL")


def schwimmen(x):
    # Kraul von der Seite: Körper waagerecht im Wasser, Arme wechseln, Beine schlagen
    # Arm 1 und 2 versetzt um eine halbe Runde: vorn strecken (90°), unter dem Körper ziehen, an der Hüfte raus,
    # über Wasser zurück. Ellbogen im Zug leicht gebeugt, in der Rückholphase hoch.
    w = 90 + 360 * x
    zug = lambda a: 22 * math.sin(math.radians(a - 90)) if 90 <= (a % 360) <= 270 else -38 * math.sin(math.radians(a - 270))
    b = 7 * math.sin(math.radians(720 * x))
    return hal(huefte=(40, 72), t=92, k=-8, o1=w, u1=w + zug(w), o2=w + 180, u2=w + 180 + zug(w + 180),
               s1=270 + b, w1=274 + b, s2=270 - b, w2=274 - b, f1=272 + b, f2=272 - b)


arch("schwimmen", "seite", schwimmen, dauer=0.8, schluessel=17, zyklisch=True, szene=[("linie", (-10, 70), (130, 70), 1.2)])


# ================= Ringe und Cardio im Studio (Wunsch Bastian 2026-12-26) =================
# Ringe: Gurt von oben (Anker, sonst senkrecht über der Hand), Ring um die Hand (Last-Art "RINGE").
_BARREN = [("linie", (46, 46), (74, 46), 2.4, "dunkel"), ("linie", (70, 46), (70, 104), 2.2)]
arch("dips_ringe", "seite", dips, punkte=H2, art="RINGE")


def stuetz(x):
    # Stütz oben halten, nur leichtes Nachspannen
    return dips(L(0, 0.07, x))


arch("stuetz_ringe", "seite", stuetz, punkte=H2, art="RINGE", dauer=3.6)
arch("stuetz", "seite", stuetz, szene=_BARREN, dauer=3.6)


def _gerade(n, fix):
    # Körper als gerade Linie, Neigung n über dem Boden, Kopf links; fix = (Gelenk, Punkt)
    return dict(t=-90 + n, s=90 + n, w=90 + n, punkt=fix)


def liegestuetz_ringe(x):
    # Hände in den Ringen knapp über dem Boden, dadurch etwas steiler als am Boden
    n = L(25, 13, x)
    b = _gerade(n, ("T1", (104, 103.5)))
    sx = gelenke("seite", hal(f=170, **b))["S0"][0]
    return hal(f=170, **b, arm=[(1, (sx + 1, 95), -1), (2, (sx + 2, 95), -1)])


arch("liegestuetz_ringe", "seite", liegestuetz_ringe, punkte=H2, art="RINGE")


def ringfly(x):
    # Fliegende aus dem Liegestütz: Arme bleiben gestreckt und öffnen zur Seite (von der Seite verkürzt), Körper sinkt
    hand_y = 95.0
    def schulter(n):
        return gelenke("seite", hal(f=170, **_gerade(n, ("T1", (104, 103.5)))))["S0"]
    lo, hi = 5.0, 60.0
    for _ in range(40):  # Startneigung: gestreckte Arme reichen genau bis zu den Ringen
        mid = (lo + hi) / 2
        if schulter(mid)[1] + 33 > hand_y:
            lo = mid
        else:
            hi = mid
    n0 = (lo + hi) / 2
    n = L(n0, n0 - 13, x)
    af = max(0.3, min(1.0, (hand_y - schulter(n)[1]) / 33))
    return hal(f=170, **_gerade(n, ("T1", (104, 103.5))), o=182, u=182, af=af)


arch("ringfly", "seite", ringfly, punkte=H2, art="RINGE")


def klimmzug_ringe(id, ansicht, breite):
    def fn(x):
        return hal(ansicht, huefte=(60, L(59, 41, x)), s1=172, w1=190, f1=0,
                   arm=[(1, (60 + breite, 4), 1), (2, (60 - breite, 4), -1)])
    arch(id, ansicht, fn, punkte=H2, art="RINGE")


klimmzug_ringe("klimmzug_ringe", "hinten", 16)
klimmzug_ringe("chinup_ringe", "vorn", 10)


def beinheben_ringe(x):
    return hal(o=-4, u=-4, s=L(162, 84, x), w=L(212, 88, x), f=L(130, 40, x), t=L(0, -10, x), punkt=("HA1", (60, 2)))


arch("beinheben_ringe", "seite", beinheben_ringe, punkte=H2, art="RINGE")


# Umgekehrtes Rudern: Rückenlage im Schräghang, Fersen am Boden, Brust zum Griff
_UR_FERSE = ("F1", (100, 103.2))


def _ur_schulter(n):
    return gelenke("seite", hal(f=0, **_gerade(n, _UR_FERSE)))["S0"]


# Start: Arme gestreckt senkrecht zum Körper; Ende: Brust etwa eine Handbreit unter dem Griff
_UR_N0 = 20.0
_UR_GRIFF = add(_ur_schulter(_UR_N0), d(_UR_N0), 32.0)


def _ur_ende():
    lo, hi = _UR_N0, 70.0
    for _ in range(40):
        mid = (lo + hi) / 2
        s = _ur_schulter(mid)
        if math.hypot(s[0] - _UR_GRIFF[0], s[1] - _UR_GRIFF[1]) > 14:
            lo = mid
        else:
            hi = mid
    return (lo + hi) / 2


_UR_N1 = _ur_ende()


def umgrudern(x):
    n = L(_UR_N0, _UR_N1, x)
    b = _gerade(n, _UR_FERSE)
    return hal(f=n, **b, arm=[(1, _UR_GRIFF, 1), (2, (_UR_GRIFF[0] + 1, _UR_GRIFF[1]), 1)])


# Stange von der Seite: dicker Punkt über dem Griff, Ständer hinten außerhalb der Figur
arch("umgrudern", "seite", umgrudern, szene=[("linie", (_UR_GRIFF[0] + 2, _UR_GRIFF[1] - 1.5), (_UR_GRIFF[0] + 12, -6), 1.2),
                                             ("linie", (_UR_GRIFF[0] - 0.5, _UR_GRIFF[1] - 1.5), (_UR_GRIFF[0] + 1.5, _UR_GRIFF[1] - 1.5), 4, "dunkel")])
arch("umgrudern_ringe", "seite", umgrudern, punkte=H2, art="RINGE")


def ringcurl(x):
    # Stehend in Rücklage, Ringe vorn oben; nur die Ellbogen beugen, der Körper richtet sich dabei auf
    n = L(34, 16, x)
    b = dict(t=-n, s=180 - n, w=180 - n, f=90)
    p = hal(fuss=(1, 82), **b)
    g = gelenke("seite", p)
    s0 = g["S0"]
    start = add(s0, d(62), 32.4)
    ende = add(g["KOPF"], d(60), 7)
    ziel = (L(start[0], ende[0], x), L(start[1], ende[1], x))
    return hal(fuss=(1, 82), **b, arm=[(1, ziel, 1), (2, (ziel[0] - 1, ziel[1]), 1)])


arch("ringcurl", "seite", ringcurl, punkte=H2, art="RINGE", anker=(108, -6))


def ringtrizeps(x):
    # Vorgeneigt, Arme vorn oben; Ellbogen beugen, Stirn sinkt zu den Händen
    n = L(26, 40, x)
    b = dict(t=n, s=180 + n, w=180 + n, f=90)
    p = hal(fuss=(1, 34), **b)
    g = gelenke("seite", p)
    start = add(g["S0"], d(n + 62), 32.4)
    ende = add(g["KOPF"], d(n + 40), 9)
    ziel = (L(start[0], ende[0], x), L(start[1], ende[1], x))
    return hal(fuss=(1, 34), **b, arm=[(1, ziel, -1), (2, (ziel[0] + 1, ziel[1]), -1)])


arch("ringtrizeps", "seite", ringtrizeps, punkte=H2, art="RINGE", anker=(96, -6))


def fallout(x):
    # Kniend, Körper von Knie bis Kopf gerade nach vorn kippen, Arme schieben die Ringe gestreckt nach vorn oben
    m = L(12, 56, x)
    a = L(156, m - 8, x)
    return hal(t=m, s=180 + m, w=270, f=268, o=a, u=a, punkt=("K1", (40, 101.5)))


arch("fallout_ringe", "seite", fallout, punkte=H2, art="RINGE", anker=(112, -6))


def lsitz(hand):
    def fn(x):
        b = L(98, 88, x)
        return hal(t=2, o=180, u=180, s=b, w=b, f=8, punkt=("HA1", hand))
    return fn


# Ohne Ringe: Hände auf zwei niedrigen Griffen (Parallettes), damit das Gesäß sichtbar frei ist
arch("lsitz", "seite", lsitz((52, 93)), szene=[("kasten", (47, 94.5, 57, 104))], dauer=3.6)
arch("lsitz_ringe", "seite", lsitz((52, 66)), punkte=H2, art="RINGE", dauer=3.6)


# Cardio im Studio
arch("laufband", "seite", laufen, dauer=1.0,
     szene=[("kasten", (18, 101.5, 98, 105)), ("linie", (98, 103), (90, 46), 2.6, "dunkel"), ("linie", (80, 50), (92, 47), 3, "dunkel")])


def gehen(x):
    return hal(huefte=(55, 58.2), t=3, s1=L(160, 200, x), w1=L(168, 214, x), s2=L(200, 160, x), w2=L(214, 168, x),
               f1=L(70, 110, x), f2=L(110, 70, x), o1=L(198, 162, x), u1=L(190, 150, x), o2=L(162, 198, x), u2=L(150, 190, x))


arch("gehen", "seite", gehen, dauer=1.4)


def treppe(x):
    hoch, tief = (66, 86.3), (52, 94.3)
    f1 = (L(hoch[0], tief[0], x), L(hoch[1], tief[1], x))
    f2 = (L(tief[0], hoch[0], x), L(tief[1], hoch[1], x))
    return hal(huefte=(50, L(45, 43, abs(2 * x - 1))), t=8, f=90, arm=[(1, (74, 52), -1), (2, (74, 52), -1)],
               bein=[(1, f1, -1), (2, f2, -1)])


arch("treppe", "seite", treppe, dauer=1.2,
     szene=[("kasten", (40, 96, 94, 104)), ("kasten", (58, 88, 94, 96)), ("linie", (94, 104), (88, 48), 2.6, "dunkel"), ("linie", (70, 52), (90, 49), 3, "dunkel")])


def armergometer(x):
    kurbel = (72, 50)
    w = L(0, 360, x)
    p1 = (kurbel[0] + 6 * math.sin(math.radians(w)), kurbel[1] - 6 * math.cos(math.radians(w)))
    p2 = (kurbel[0] - 6 * math.sin(math.radians(w)), kurbel[1] + 6 * math.cos(math.radians(w)))
    return hal(huefte=(40, 71), t=4, f=90, arm=[(1, p1, -1), (2, p2, -1)], bein=[(1, (66, BODEN), -1), (2, (64, BODEN), -1)])


arch("armergometer", "seite", armergometer, dauer=1.0, schluessel=13, zyklisch=True,
     szene=[("linie", (30, 74), (48, 74), 3.4, "dunkel"), ("linie", (40, 75), (40, 104), 2.2), ("linie", (86, 104), (78, 50), 2.6, "dunkel"),
            ("linie", (71, 50), (73, 50), 3.4, "dunkel")])


# Rückfall für unbekannte Übungen: ruhig stehen
arch("stehen_vorn", "vorn", lambda x: hal("vorn", fuss=(1, 66), o1=170, u1=172, s1=177, w1=180, z=L(0, 0.6, x)), dauer=4)
arch("stehen_hinten", "hinten", lambda x: hal("hinten", fuss=(1, 66), o1=170, u1=172, s1=177, w1=180, z=L(0, 0.6, x)), dauer=4)


# ================= Zuordnung Bewegung -> Muster (je Gerät) =================
ZUORDNUNG = {
    "bankdruecken": {"*": "bankdruecken", "ma": "brustpresse"},
    "schraegbank": {"*": "schraegbank", "ma": "brustpresse_schraeg"},
    "negativbank": {"*": "negativbank", "ma": "brustpresse_negativ"},
    "brustpresse": "brustpresse",
    "fliegende": {"*": "fliegende", "kh": "fliegende_bank", "kabel": "kabelcross"},
    "schraegfliegende": {"*": "schraegfliegende", "kabel": "kabelcross"},
    "butterfly": "fliegende",
    "kabelcross": "kabelcross",
    "liegestuetz": "liegestuetz",
    "dips": "dips",
    "kreuzheben": {"*": "kreuzheben", "kh": "kreuzheben_kh", "kb": "kreuzheben_kh"},
    "sumo": "sumo",
    "trapbar": "kreuzheben:LH",
    "rumaenisch": "rumaenisch",
    "klimmzug": "klimmzug",
    "chinup": "chinup",
    "latzug": "latzug",
    "latzugeng": "latzugeng",
    "rudern": "rudern",
    "pendlay": "pendlay",
    "einarm": {"*": "einarm", "kabel": "kabelrudern"},
    "kabelrudern": "kabelrudern",
    "tbar": "tbar",
    "brustgestuetzt": "brustgestuetzt",
    "pullover": {"*": "pullover", "kabel": "pullover_kabel"},
    "shrugs": "shrugs",
    "facepull": "facepull",
    "hyperext": {"*": "hyperext", "ma": "rueckenstrecker_ma"},
    "goodmorning": "goodmorning",
    "schulterdruecken": "schulterdruecken",
    "arnold": "arnold",
    "pushpress": "pushpress",
    "seitheben": "seitheben",
    "frontheben": "frontheben",
    "reversefly": "reversefly",
    "aufrechtrudern": "aufrechtrudern",
    "bizepscurl": {"*": "bizepscurl", "ma": "scottcurl"},
    "hammercurl": "bizepscurl",
    "scottcurl": "scottcurl",
    "konzentration": "konzentration",
    "schraegcurl": "schraegcurl",
    "trizepsdruecken": "trizepsdruecken",
    "stirndruecken": "stirndruecken",
    "trizepsueberkopf": "trizepsueberkopf",
    "enges": "bankdruecken",
    "trizepsdips": {"*": "trizepsdips", "ma": "trizepsmaschine"},
    "trizepsmaschine": "trizepsmaschine",
    "kickback": "kickback",
    "handgelenk": "handgelenk",
    "farmer": "farmer",
    "kniebeuge": {"*": "kniebeuge", "kh": "kniebeuge_kh"},
    "frontkniebeuge": "frontkniebeuge",
    "goblet": "goblet",
    "hackenschmidt": "hackenschmidt",
    "bulgarisch_hack": "bulgarisch_hack",
    "beinpresse": "beinpresse",
    "ausfallschritt": "ausfallschritt",
    "bulgarisch": "bulgarisch",
    "stepup": "stepup",
    "beinstrecker": "beinstrecker",
    "beincurl": "beincurl",
    "beincurlsitz": "beincurlsitz",
    "hipthrust": "hipthrust",
    "glutebridge": "glutebridge",
    "kickbackbein": "kickbackbein",
    "abduktor": "abduktor",
    "adduktor": "adduktor",
    "wadenstehend": {"*": "wadenstehend", "kh": "wadenstehend_kh", "kg": "wadenstehend_kh", "": "wadenstehend_kh"},
    "wadensitzend": "wadensitzend",
    "wadenpresse": "wadenpresse",
    "kbswing": "kbswing",
    "crunch": "crunch",
    "kabelcrunch": "kabelcrunch",
    "beinheben": "beinheben",
    "plank": "plank",
    "russian": "russian:KH",
    "abroller": "abroller",
    "woodchop": "woodchop",
    "laufen": "laufen",
    "radfahren": "radfahren",
    "rudergeraet": "rudergeraet",
    "crosstrainer": "crosstrainer",
    "seilspringen": "seilspringen",
}
ZUORDNUNG.update({"katana": "katana:KABEL", "rotatoren": {"*": "rotatoren:KABEL", "band": "rotatoren:BAND"}, "schwimmen": "schwimmen"})
# Ringe und Cardio im Studio (2026-12-26)
ZUORDNUNG["liegestuetz"] = {"*": "liegestuetz", "ringe": "liegestuetz_ringe:RINGE"}
ZUORDNUNG["dips"] = {"*": "dips", "ringe": "dips_ringe:RINGE"}
ZUORDNUNG["klimmzug"] = {"*": "klimmzug", "ringe": "klimmzug_ringe:RINGE"}
ZUORDNUNG["chinup"] = {"*": "chinup", "ringe": "chinup_ringe:RINGE"}
ZUORDNUNG["fliegende"]["ringe"] = "ringfly:RINGE"
ZUORDNUNG["bizepscurl"]["ringe"] = "ringcurl:RINGE"
ZUORDNUNG["trizepsueberkopf"] = {"*": "trizepsueberkopf", "ringe": "ringtrizeps:RINGE"}
ZUORDNUNG["beinheben"] = {"*": "beinheben", "ringe": "beinheben_ringe:RINGE"}
ZUORDNUNG["abroller"] = {"*": "abroller", "ringe": "fallout_ringe:RINGE"}
ZUORDNUNG.update({
    "umgrudern": {"*": "umgrudern", "ringe": "umgrudern_ringe:RINGE"},
    "stuetz": {"*": "stuetz", "ringe": "stuetz_ringe:RINGE"},
    "lsitz": {"*": "lsitz", "ringe": "lsitz_ringe:RINGE"},
    "laufband": "laufband", "gehen": "gehen", "treppe": "treppe", "armergometer": "armergometer",
})

# ================= Stichworte für Übungen ohne Katalogtreffer =================
# (Wortanfänge im normierten Namen ohne Gerätewörter, Bewegung aus ZUORDNUNG, Gerätekürzel wenn der Name keins nennt).
# Reihenfolge zählt: das erste passende Stichwort gewinnt.
STICHWORTE = [
    (["katana"], "katana", "kabel"),
    (["rotator", "external rotation", "internal rotation", "aussenrotation", "innenrotation"], "rotatoren", "kabel"),
    (["swim", "schwimm", "kraul", "brustschwimm"], "schwimmen", ""),
    (["iso lateral pulldown", "iso lateral pull down"], "latzug", "ma"),
    (["pulldown", "pull down", "latzug", "lat pull"], "latzug", "kabel"),
    (["pull up", "pullup", "chin", "klimmzug"], "klimmzug", ""),
    (["lateral", "side raise", "seitheben", "seitlich"], "seitheben", "kh"),
    (["front raise", "frontheben"], "frontheben", "kh"),
    (["rear delt", "reverse fly", "reverse butterfly"], "reversefly", "ma"),
    (["face pull"], "facepull", "kabel"),
    (["tricep curl", "triceps curl", "tricep push", "triceps push", "pushdown", "push down", "pressdown"], "trizepsdruecken", "kabel"),
    (["tricep ext", "triceps ext", "overhead ext", "trizeps"], "trizepsueberkopf", "kh"),
    (["skull", "french"], "stirndruecken", "ez"),
    (["kickback"], "kickback", "kh"),
    (["hammer"], "hammercurl", "kh"),
    (["preacher", "scott"], "scottcurl", "ez"),
    (["bicep", "biceps", "bizeps", "curl"], "bizepscurl", "kh"),
    (["shoulder press", "overhead press", "military", "schulterdr"], "schulterdruecken", "ma"),
    (["leg press", "beinpresse"], "beinpresse", "ma"),
    (["leg ext", "beinstreck"], "beinstrecker", "ma"),
    (["leg curl", "beinbeug"], "beincurl", "ma"),
    (["calf", "wade"], "wadenstehend", "ma"),
    (["bulgarian hack", "hack split", "split hack"], "bulgarisch_hack", "ma"),
    (["hack"], "hackenschmidt", "ma"),
    (["bulgarian", "split squat", "bulgarisch"], "bulgarisch", "kh"),
    (["squat", "kniebeug"], "kniebeuge", "lh"),
    (["decline", "negativ"], "negativbank", "lh"),
    (["incline", "schraeg"], "schraegbank", "lh"),
    (["chest press", "brustpresse"], "brustpresse", "ma"),
    (["fly", "flye", "butterfly", "pec deck"], "fliegende", "ma"),
    (["crossover", "cross over"], "kabelcross", "kabel"),
    (["bench", "bankdr", "press"], "bankdruecken", "lh"),
    (["dip"], "dips", ""),
    (["bock", "back ext", "hyperext", "rueckenstreck", "unterer r"], "hyperext", ""),
    (["deadlift", "kreuzheb"], "kreuzheben", "lh"),
    (["row machine", "rowing", "ergo"], "rudergeraet", ""),
    (["row", "ruder"], "kabelrudern", "kabel"),
    (["shrug"], "shrugs", "kh"),
    (["lunge", "ausfall"], "ausfallschritt", "kh"),
    (["abduct", "abdukt"], "abduktor", "ma"),
    (["adduct", "addukt"], "adduktor", "ma"),
    (["hip thrust", "glute", "bridge"], "hipthrust", "lh"),
    (["crunch", "sit up", "situp", "bauch"], "crunch", ""),
    (["plank", "unterarmst"], "plank", ""),
    (["leg raise", "knee raise", "beinheb"], "beinheben", ""),
    (["bike", "cycl", "rad", "spinning"], "radfahren", ""),
    (["elliptical", "cross trainer", "crosstrain"], "crosstrainer", ""),
    (["stair", "stepper", "stepmill", "treppe"], "treppe", ""),
    (["arm ergo", "arm bike", "arm cycle", "upper body ergo", "handbike", "armergo"], "armergometer", ""),
    (["inverted row", "ring row", "australian", "body row"], "umgrudern", ""),
    (["support hold", "stuetz"], "stuetz", ""),
    (["l sit", "lsit", "l sitz"], "lsitz", ""),
    (["treadmill", "laufband"], "laufband", ""),
    (["walk", "hike", "geh", "wander", "spazier"], "gehen", ""),
    (["run", "jog", "lauf", "treadmill", "cardio", "walk"], "laufen", ""),
]


# ================= Mobil: Aufwärmen, Dehnen, Stabilisierung (2026-12-01) =================
# Ohne Gerät. Ids beginnen mit „m_“, die App ordnet sie in Mobil.kt den Übungen zu (nicht über ZUORDNUNG).
# Haltepositionen (Dehnen, Stabi) laufen langsam zwischen locker (x = 0) und voller Position (x = 1).
SIN = lambda w: math.sin(math.radians(w))
COS = lambda w: math.cos(math.radians(w))
BODEN_Y = 104.0


def _beine_stehen(x0=55):
    return dict(fuss=(1, x0))


def m_hampelmann(x):
    hop = SIN(180 * x) * 2.5
    return hal("vorn", huefte=(60, 57.3 - hop - 1.2 * x), o1=L(172, 14, x), u1=L(174, 6, x), s1=L(177, 166, x), w1=L(180, 170, x))


arch("m_hampelmann", "vorn", m_hampelmann, dauer=0.6)


def m_knieheben(x):
    w = 360 * x
    a1, a2 = max(0.0, SIN(w)), max(0.0, -SIN(w))
    return hal(huefte=(55, 57.3 - 1.5 * max(a1, a2)), t=-2, s1=L(180, 92, a1), w1=L(180, 186, a1), f1=L(90, 120, a1),
               s2=L(180, 92, a2), w2=L(180, 186, a2), f2=L(90, 120, a2),
               o1=L(175, 125, a2) - 30 * a1, u1=L(120, 60, a2), o2=L(175, 125, a1) - 30 * a2, u2=L(120, 60, a1))


arch("m_knieheben", "seite", m_knieheben, dauer=0.45, schluessel=13, zyklisch=True)


def m_armkreisen(x):
    w = 180 + 360 * x
    return hal(fuss=(1, 52), o=w, u=w + 4)


arch("m_armkreisen", "seite", m_armkreisen, dauer=0.9, schluessel=13, zyklisch=True)


def m_bandziehen(x):
    # Arme auf Schulterhöhe: vorn zusammen (verkürzt, zeigen zum Betrachter) → weit zur Seite
    return hal("vorn", fuss=(1, 66), o1=88, u1=88, af=L(0.2, 1.0, x))


arch("m_bandziehen", "vorn", m_bandziehen, dauer=1.4)


def m_handgelenke(x):
    return hal(fuss=(1, 50), o=172, u=92, h1=45 * SIN(360 * x), h2=45 * SIN(360 * x + 180))


arch("m_handgelenke", "seite", m_handgelenke, dauer=0.8, schluessel=13, zyklisch=True)


def _vierfuessler(t=74, knie_x=40, **kw):
    """Vierfüßlerstand von der Seite, Kopf rechts: Knie am Boden, Hände unter den Schultern."""
    p = hal(t=t, s=180, w=270, f=270, punkt=("K1", (knie_x, 101.5)), **kw)
    g = gelenke("seite", p)
    arm = []
    for nr in (1, 2):
        if "o%d" % nr not in kw:
            arm.append((nr, (g["S0"][0] + (0.5 if nr == 1 else 1.5), 102.2), 1))
    return hal(t=t, s=180, w=270, f=270, punkt=("K1", (knie_x, 101.5)), arm=arm, **kw)


def m_katzekuh(x):
    return _vierfuessler(t=L(78, 68, x), k=L(-28, 46, x))


arch("m_katzekuh", "seite", m_katzekuh, dauer=2.4)


def m_aufdrehen(x):
    # Hand bleibt am Hinterkopf (Unterarm fest gebeugt), der Ellbogen dreht von unten über hinten zur Decke.
    o = L(196, 366, x)
    return _vierfuessler(t=74, k=L(30, -20, x), o2=o, u2=o - 145)


arch("m_aufdrehen", "seite", m_aufdrehen, dauer=1.8)


def m_hueftkreisen(x):
    w = 360 * x
    hx, hy = 60 + 4.5 * SIN(w), 54.2 + 0.4 * COS(w)
    return hal("vorn", huefte=(hx, hy), t=-6 * SIN(w), bein=[(1, (66.5, BODEN_V), -1), (2, (53.5, BODEN_V), 1)],
               arm=[(1, (hx + 10, hy - 2), -1), (2, (hx - 10, hy - 2), 1)])


arch("m_hueftkreisen", "vorn", m_hueftkreisen, dauer=1.0, schluessel=13, zyklisch=True)


def m_beinpendel(x):
    s = L(212, 108, x)
    return hal(fuss=(2, 50), s1=s, w1=s + L(14, 2, x), f1=L(130, 80, x), o1=L(150, 205, x), u1=L(140, 200, x), o2=94, u2=94)


arch("m_beinpendel", "seite", m_beinpendel, dauer=0.8, szene=[("linie", (84, 30), (84, 104), 2.6, "dunkel")])


def m_beinpendel_seit(x):
    s = L(150, 212, x)
    return hal("vorn", fuss=(2, 54), s1=s, w1=s, o1=L(150, 170, x), o2=-150, u2=-150)


arch("m_beinpendel_seit", "vorn", m_beinpendel_seit, dauer=0.8)


def m_kniebeuge(x):
    t = L(0, 40, x)
    return hal(fuss=(1, 55), t=t, s=L(180, 97, x), w=L(180, 205, x), o=L(178, 88, x), u=L(178, 90, x))


arch("m_kniebeuge", "seite", m_kniebeuge)


def m_ausfall_dreh(x):
    hy = L(56.9, 68, x)
    return hal(huefte=(56, hy), t=L(0, 4, x), f1=90, f2=L(110, 128, x), o1=L(178, 60, x), u1=L(178, 60, x), o2=L(178, 120, x), u2=L(178, 110, x),
               bein=[(1, (70, BODEN), -1), (2, (38, BODEN - L(0, 3, x)), -1)])


arch("m_ausfall_dreh", "seite", m_ausfall_dreh, dauer=1.8)


def _ausfall_tief(t, hx=54, hy=74):
    return dict(huefte=(hx, hy), t=t, f1=90, f2=130, bein=[(1, (74, BODEN), -1), (2, (24, BODEN - 5.5), -1)])


def m_weltbeste(x):
    kw = _ausfall_tief(62)
    p = hal(**kw)
    g = gelenke("seite", p)
    return hal(**kw, k=L(10, -50, x), o1=L(186, 2, x), u1=L(186, 2, x), arm=[(2, (g["A1"][0] - 6, 102.3), -1)])


arch("m_weltbeste", "seite", m_weltbeste, dauer=2.0)


def m_hueftbeuge(x):
    t = L(0, 72, x)
    p = hal(fuss=(1, 55), t=t, s=L(178, 164, x), w=184)
    g = gelenke("seite", p)
    return hal(fuss=(1, 55), t=t, s=L(178, 164, x), w=184, arm=[(1, (g["H"][0] + 6, g["H"][1] - 2), 1), (2, (g["H"][0] + 5, g["H"][1] - 2), 1)])


arch("m_hueftbeuge", "seite", m_hueftbeuge)


def m_raupe(x):
    # Füße bleiben stehen, Hände wandern vom Fuß bis in den Liegestütz
    A = (36.0, BODEN)
    s = L(176, 254, x)
    ds = d(s)
    hu = (A[0] - ds[0] * (L_OS + L_US), A[1] - ds[1] * (L_OS + L_US))
    t = L(150, 72, x)
    hand = (L(56, 92, x), 102.3)
    return hal(huefte=hu, t=t, k=L(-20, 10, x), s=s, w=s, f=L(90, 160, x), arm=[(1, hand, -1), (2, (hand[0] + 1, hand[1]), -1)])


arch("m_raupe", "seite", m_raupe, dauer=2.4)


def m_wadenheben(x):
    return hal(huefte=(55, L(57.3, 53.6, x)), f=L(90, 132, x), o=176, u=176)


arch("m_wadenheben", "seite", m_wadenheben, dauer=1.0)


# ---------- Dehnen ----------
def m_d_brust(x):
    o = L(256, 276, x)
    return hal(fuss=(1, 62), t=L(0, 8, x), o1=o, u1=o + 92, o2=176, u2=176)


arch("m_d_brust", "seite", m_d_brust, dauer=3.0, szene=[("linie", (44, 10), (44, 104), 3.0, "dunkel")])


def m_d_seitneigen(x):
    t = L(-2, -24, x)
    p = hal("vorn", fuss=(1, 66), t=t)
    g = gelenke("vorn", p)
    return hal("vorn", fuss=(1, 66), t=t, k=L(0, -8, x), o1=L(-20, -60, x), u1=L(-30, -72, x), arm=[(2, (g["H"][0] - 10, g["H"][1] - 2), 1)])


arch("m_d_seitneigen", "vorn", m_d_seitneigen, dauer=3.0)


def m_d_schulter(x):
    o = L(-120, -88, x)
    p = hal("vorn", fuss=(1, 66), o1=o, u1=o)
    g = gelenke("vorn", p)
    return hal("vorn", fuss=(1, 66), o1=o, u1=o, k=L(0, 8, x), arm=[(2, (g["E1"][0] + 1, g["E1"][1] + 1), 1)])


arch("m_d_schulter", "vorn", m_d_schulter, dauer=3.0)


def m_d_trizeps(x):
    o = L(10, -12, x)
    p = hal(fuss=(1, 56), o1=o, u1=L(150, 176, x))
    g = gelenke("seite", p)
    return hal(fuss=(1, 56), o1=o, u1=L(150, 176, x), k=12, arm=[(2, (g["E1"][0] + 1.5, g["E1"][1] - 1), -1)])


arch("m_d_trizeps", "seite", m_d_trizeps, dauer=3.0)


def m_d_bizeps(x):
    o = L(246, 272, x)
    return hal(fuss=(1, 62), t=L(0, 6, x), o1=o, u1=o, h1=-70, o2=176, u2=176)


arch("m_d_bizeps", "seite", m_d_bizeps, dauer=3.0, szene=[("linie", (31, 10), (31, 104), 3.0, "dunkel")])


def m_d_unterarm(x):
    p = hal(fuss=(1, 50), o1=92, u1=92, h1=L(-20, -82, x))
    g = gelenke("seite", p)
    return hal(fuss=(1, 50), o1=92, u1=92, h1=L(-20, -82, x), arm=[(2, (g["HA1"][0] + 0.5, g["HA1"][1] - 1), -1)])


arch("m_d_unterarm", "seite", m_d_unterarm, dauer=3.0)


def m_d_nacken(x):
    p = hal("vorn", fuss=(1, 66), k=L(0, -36, x))
    g = gelenke("vorn", p)
    return hal("vorn", fuss=(1, 66), k=L(0, -36, x), o1=176, u1=176, arm=[(2, (g["KOPF"][0] - 3, g["KOPF"][1] - 3), 1)])


arch("m_d_nacken", "vorn", m_d_nacken, dauer=3.0)


def m_d_quad(x):
    w = L(300, 352, x)
    p = hal(fuss=(2, 54), s1=L(184, 192, x), w1=w, f1=w + 80)
    g = gelenke("seite", p)
    return hal(fuss=(2, 54), s1=L(184, 192, x), w1=w, f1=w + 80, o2=110, u2=104, arm=[(1, (g["A1"][0] - 1, g["A1"][1]), 1)])


arch("m_d_quad", "seite", m_d_quad, dauer=3.0)


def m_d_hueftbeuger(x):
    knie = (40.0, 101.5)
    hx = L(48, 56, x)
    dx = hx - knie[0]
    hy = knie[1] - math.sqrt(max(L_OS * L_OS - dx * dx, 1))
    s2 = winkel_zu((hx, hy), knie)
    p = hal(huefte=(hx, hy), t=L(4, -6, x), s2=s2, w2=270, f2=270, bein=[(1, (78, BODEN), -1)])
    g = gelenke("seite", p)
    return hal(huefte=(hx, hy), t=L(4, -6, x), s2=s2, w2=270, f2=270, bein=[(1, (78, BODEN), -1)],
               arm=[(1, (g["K1"][0] - 2, g["K1"][1] - 3), 1), (2, (g["K1"][0] - 3, g["K1"][1] - 2), 1)])


arch("m_d_hueftbeuger", "seite", m_d_hueftbeuger, dauer=3.0)


def m_d_beinbeuger(x):
    ferse = (88.0, 80.0)
    t = L(10, 48, x)
    p = hal(fuss=(2, 50), t=t, bein=[(1, ferse, -1)], f1=40)
    g = gelenke("seite", p)
    ziel = (L(g["K1"][0], g["A1"][0] - 4, x * 0.6), L(g["K1"][1], g["A1"][1] - 1, x * 0.6) - 2)
    return hal(fuss=(2, 50), t=t, k=10, bein=[(1, ferse, -1)], f1=40, arm=[(1, ziel, 1), (2, ziel, 1)])


arch("m_d_beinbeuger", "seite", m_d_beinbeuger, dauer=3.0, szene=[("kasten", (82, 82, 100, 104))])


def _liegen(t=-90, h=(56, 97.5), **kw):
    return hal(t=t, huefte=h, **kw)


def m_d_gesaess(x):
    # Rückenlage, Kopf links: Bein 1 angewinkelt zur Brust gezogen, Knöchel 2 darüber (Figur 4, von der Seite)
    kw = dict(s1=L(30, 4, x), w1=L(96, 84, x), f1=L(170, 160, x), s2=L(36, 14, x), w2=L(126, 110, x), f2=90, k=-8)
    g = gelenke("seite", _liegen(**kw))
    return _liegen(**kw, arm=[(1, (g["K1"][0] + 2, g["K1"][1] + 3), 1), (2, (g["K2"][0] + 1, g["K2"][1] + 3), 1)])


arch("m_d_gesaess", "seite", m_d_gesaess, dauer=3.0)


_BEUGE_AUSSEN = (-1, 1)  # Knie nach außen


def m_d_schmetterling(x):
    s = L(118, 104, x)
    # Füße zusammen vorn am Boden (per IK), Knie fallen nach außen; vorher standen die Füße unter dem Boden.
    fx = L(3.0, 2.0, x)
    return hal("vorn", huefte=(60, 94), t=0, s1=s, w1=-128, os=0.85, o1=L(170, 158, x), u1=L(150, 196, x),
               k=L(0, 10, x), bein=[(1, (60 + fx, 98.0), _BEUGE_AUSSEN[0]), (2, (60 - fx, 98.0), _BEUGE_AUSSEN[1])])


arch("m_d_schmetterling", "vorn", m_d_schmetterling, dauer=3.0)


def m_d_waden(x):
    t = L(18, 30, x)
    hu = (L(54, 58, x), 59)
    p = hal(huefte=hu, t=t, bein=[(1, (70, BODEN), -1), (2, (30, BODEN), -1)], f1=90, f2=L(110, 90, x))
    g = gelenke("seite", p)
    return hal(huefte=hu, t=t, bein=[(1, (70, BODEN), -1), (2, (30, BODEN), -1)], f1=90, f2=L(110, 90, x), k=-10,
               arm=[(1, (92, g["S0"][1] - 2), -1), (2, (92, g["S0"][1] - 1), -1)])


arch("m_d_waden", "seite", m_d_waden, dauer=3.0, szene=[("linie", (95, 10), (95, 104), 3.0, "dunkel")])


def m_d_drehung(x):
    # Rückenlage, Kopf links: oberes Knie sinkt über den Körper (von der Seite: Knie kommt zum Betrachter und nach unten)
    return _liegen(s1=L(30, 70, x), w1=L(140, 122, x), f1=L(170, 180, x), os=L(1.0, 0.62, x), s2=88, w2=90, f2=10,
                   o=-92, u=-92, k=L(0, -14, x))


arch("m_d_drehung", "seite", m_d_drehung, dauer=3.0)


def m_d_kobra(x):
    # Hände bleiben neben der Brust am Boden (hinter der Schulter), Ellbogen zeigen nach hinten oben und strecken sich
    # beim Aufrichten etwas. Vorher lagen die Hände vor der Schulter, der Ellbogen knickte nach vorn bzw. in den Boden.
    t = L(90, 48, x)
    g0 = gelenke("seite", hal(t=90, s=270, w=270, f=270, punkt=("H", (50, 98))))
    return hal(t=t, s=270, w=270, f=270, k=L(-6, -30, x), punkt=("H", (50, 98)),
               arm=[(1, (g0["S1"][0] - 6, 102.3), 1), (2, (g0["S1"][0] - 5, 102.3), 1)])


arch("m_d_kobra", "seite", m_d_kobra, dauer=3.0)


def m_d_kind(x):
    knie = (64.0, 101.5)
    hu = (L(50, 44, x), L(84, 92, x))
    s = winkel_zu(hu, knie)
    t = L(70, 97, x)
    return hal(huefte=hu, t=t, k=L(0, 8, x), s=s, w=270, f=270, os=math.hypot(knie[0] - hu[0], knie[1] - hu[1]) / L_OS,
               arm=[(1, (L(96, 104, x), 102.3), -1), (2, (L(97, 105, x), 102.3), -1)])


arch("m_d_kind", "seite", m_d_kind, dauer=3.0)


# ---------- Stabilisierung ----------
def m_seitstuetz(x, fuss_y=101.0):
    # Seitstütz von vorn: Körper schräg, unterer Unterarm am Boden, Becken hebt sich
    ell = (88.0, 101.2)
    knick = L(14, 0, x)  # Becken hängt am Anfang durch
    def fig(t):
        return hal("vorn", t=t, s=t + 180 - knick, w=t + 180 - knick, o1=180, u1=90, punkt=("E1", ell), sym=False, o2=t - 30, u2=t - 30)
    lo, hi = 30.0, 89.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if gelenke("vorn", fig(mid))["A1"][1] > fuss_y - 1.5:
            lo = mid
        else:
            hi = mid
    return fig((lo + hi) / 2)


arch("m_seitstuetz", "vorn", m_seitstuetz, dauer=3.0)
arch("m_kopenhagen", "vorn", lambda x: m_seitstuetz(x, fuss_y=86.0), dauer=3.0, szene=[("kasten", (0, 86, 26, 104))])


def m_deadbug(x):
    return _liegen(s1=L(4, 72, x), w1=L(92, 78, x), f1=L(150, 170, x), s2=4, w2=92, f2=150,
                   o1=4, u1=4, o2=L(4, -84, x), u2=L(4, -84, x), k=-6)


arch("m_deadbug", "seite", m_deadbug, dauer=1.8)


def m_hollow(x):
    return _liegen(t=L(-90, -78, x), s=L(78, 74, x), w=L(78, 74, x), f=L(150, 165, x), o=L(-90, -96, x), u=L(-90, -96, x),
                   k=L(0, 14, x), h=(56, 98))


arch("m_hollow", "seite", m_hollow, dauer=3.0)


def m_birddog(x):
    return _vierfuessler(t=74, o1=L(180, 86, x), u1=L(180, 86, x), s2=L(180, 268, x), w2=270 + 6 * SIN(180 * x), f2=L(270, 0, x))


arch("m_birddog", "seite", m_birddog, dauer=2.0)


def m_superman(x):
    return hal(t=L(90, 76, x), s=L(270, 286, x), w=L(270, 288, x), f=L(270, 300, x), o=L(90, 74, x), u=L(90, 72, x), k=-14,
               punkt=("H", (50, 98)))


arch("m_superman", "seite", m_superman, dauer=2.0)


def m_ytw(x):
    # Bauchlage von oben gesehen (wie Rückansicht): Arme als Y, dann T, dann W
    if x <= 0.5:
        f = x / 0.5
        return hal("hinten", fuss=(1, 66), o1=L(28, 90, f), u1=L(28, 90, f))
    f = (x - 0.5) / 0.5
    return hal("hinten", fuss=(1, 66), o1=L(90, 132, f), u1=L(90, 36, f))


arch("m_ytw", "hinten", m_ytw, dauer=2.4)


def m_pallof(x):
    o, u = L(160, 90, x), L(60, 90, x)
    return hal(fuss=(1, 52), t=0, s=176, w=184, o=o, u=u)


arch("m_pallof", "seite", m_pallof, dauer=1.8, punkte=H2, anker=(60, 74), art="BAND")


def m_einbeinstand(x):
    w = 360 * x
    return hal(huefte=(55 + 0.8 * SIN(w), 58.0), s1=100, w1=182, f1=100, s2=180 - 0.8 * SIN(w), w2=180, o1=L(150, 140, x), u1=150, o2=L(140, 150, x), u2=140,
               t=1.2 * SIN(w))


arch("m_einbeinstand", "seite", m_einbeinstand, dauer=2.4, schluessel=9, zyklisch=True)


def m_seitschritte(x):
    w = 360 * x
    a = max(0.0, SIN(w))
    b = max(0.0, -SIN(w))
    hx = 60 + 2 * SIN(w)
    return hal("vorn", huefte=(hx, 61.5), t=0, bein=[(1, (67 + 7 * a, BODEN_V), -1), (2, (53 - 7 * b, BODEN_V), 1)],
               arm=[(1, (hx + 9, 60), -1), (2, (hx - 9, 60), 1)])


arch("m_seitschritte", "vorn", m_seitschritte, dauer=1.1, schluessel=13, zyklisch=True)


def m_wandsitz(x):
    return hal(huefte=(42, 78.5), t=L(0, 2, x), s=90, w=180, f=90, o=L(176, 172, x), u=L(176, 170, x), k=L(0, -4, x))


arch("m_wandsitz", "seite", m_wandsitz, dauer=3.0, szene=[("linie", (31, 10), (31, 104), 3.0, "dunkel")])


# ================= Mobil 2: größerer Katalog (2026-12-13) =================
# Fast alles ohne Gerät (Wunsch Bastian/Ela). Gleiche Regeln wie oben: x = 0 locker, x = 1 volle Position.
def _wechsel(x):
    """Für zyklische Bewegungen links/rechts im Wechsel: (a1, a2) je 0..1."""
    w = 360 * x
    return max(0.0, SIN(w)), max(0.0, -SIN(w))


def m_seilspringen(x):
    hop = 2.2 * x
    return hal(huefte=(55, 57.3 - hop), f=L(96, 128, x), o=164, u=L(128, 112, x), h=L(-30, 30, x), s=L(178, 182, x), w=L(182, 178, x))


arch("m_seilspringen", "seite", m_seilspringen, dauer=0.35)


def m_anfersen(x):
    a1, a2 = _wechsel(x)
    return hal(huefte=(55, 57.3 - 1.2 * max(a1, a2)), t=2, s1=L(180, 192, a1), w1=L(180, 328, a1), f1=L(90, 250, a1),
               s2=L(180, 192, a2), w2=L(180, 328, a2), f2=L(90, 250, a2),
               o1=L(170, 145, a2) + 25 * a1, u1=L(120, 70, a2), o2=L(170, 145, a1) + 25 * a2, u2=L(120, 70, a1))


arch("m_anfersen", "seite", m_anfersen, dauer=0.5, schluessel=13, zyklisch=True)


def m_eisschnell(x):
    p = SIN(360 * x)
    a = (1 + p) / 2
    hx = 60 + 9 * p
    return hal("vorn", huefte=(hx, 58.5 - 1.5 * abs(p)), t=-10 * p, sym=False,
               s1=L(178, 206, max(0.0, -p)), w1=L(180, 236, max(0.0, -p)), s2=-L(178, 206, max(0.0, p)), w2=-L(180, 236, max(0.0, p)),
               o1=150 + 40 * p, u1=150 + 40 * p, o2=-150 + 40 * p, u2=-150 + 40 * p)


arch("m_eisschnell", "vorn", m_eisschnell, dauer=1.2, schluessel=13, zyklisch=True)


def m_boxen(x):
    a1, a2 = _wechsel(x)
    return hal(fuss=(1, 60), t=6, s1=176, w1=184, s2=192, w2=178, f2=110, k=-4,
               o1=L(150, 92, a1), u1=L(28, 92, a1), o2=L(150, 92, a2), u2=L(28, 92, a2))


arch("m_boxen", "seite", m_boxen, dauer=0.7, schluessel=13, zyklisch=True)


def _stuetz_hoch(hx=50.0, hy=81.0, t=63.0, **kw):
    """Hoher Stütz von der Seite, Kopf rechts: Hände unter den Schultern auf dem Boden, Beine lang nach hinten."""
    base = dict(huefte=(hx, hy), t=t, s=243, w=243, f=200)
    base.update(kw)
    g = gelenke("seite", hal(**base))
    hand = g["S0"][0] + 1.0
    arm = [(1, (hand, 102.3), -1), (2, (hand + 1.0, 102.3), -1)]
    return hal(arm=arm, **base)


def m_bergsteiger(x):
    a1, a2 = _wechsel(x)
    return _stuetz_hoch(s1=L(243, 128, a1), w1=L(243, 236, a1), s2=L(243, 128, a2), w2=L(243, 236, a2))


arch("m_bergsteiger", "seite", m_bergsteiger, dauer=0.7, schluessel=13, zyklisch=True)


def m_seitschritt_arme(x):
    a, b = _wechsel(x)
    hx = 60 + 3 * (a - b)
    return hal("vorn", huefte=(hx, 57.6), bein=[(1, (67 + 8 * a, BODEN_V), -1), (2, (53 - 8 * b, BODEN_V), 1)],
               o1=L(172, 92, a + b), u1=L(172, 92, a + b))


arch("m_seitschritt_arme", "vorn", m_seitschritt_arme, dauer=1.0, schluessel=13, zyklisch=True)


def m_knie_ellbogen(x):
    a1, a2 = _wechsel(x)
    # Hände bleiben am Hinterkopf: Unterarm immer ~150° gebeugt (u = o - 150), nie überstreckt. Der Ellbogen der
    # Gegenseite schwenkt nach vorn unten zum gehobenen Knie, der Oberkörper beugt sich etwas mit.
    o1, o2 = L(40, 150, a2), L(40, 150, a1)
    return hal(huefte=(55, 57.3), t=18 * (a1 + a2), k=6 * (a1 + a2),
               s1=L(180, 76, a1), w1=L(180, 176, a1), f1=L(90, 120, a1), s2=L(180, 76, a2), w2=L(180, 176, a2), f2=L(90, 120, a2),
               o1=o1, u1=o1 - L(150, 135, a2), o2=o2, u2=o2 - L(150, 135, a1))


arch("m_knie_ellbogen", "seite", m_knie_ellbogen, dauer=1.1, schluessel=13, zyklisch=True)


# ---------- Aufwärmen: Gelenke ----------
def m_9090(x):
    # Sitzen von vorn, Füße weit: beide Knie oben, dann sinken beide zur rechten Seite (90/90)
    hx, hy = 60.0, 93.0
    kw = dict(sym=False, os=L(0.55, 0.9, x), s1=L(30, 104, x), w1=L(160, 200, x), s2=L(-30, 62, x), w2=L(-160, -210, x), t=L(0, -6, x))
    return hal("vorn", huefte=(hx, hy), **kw, o1=152, u1=150, o2=-152, u2=-150)


arch("m_9090", "vorn", m_9090, dauer=2.2)


def m_sprunggelenk(x):
    hu = (L(50, 58, x), L(62, 66, x))
    p = hal(huefte=hu, t=L(6, 10, x), f1=90, f2=110, bein=[(1, (72, BODEN), -1), (2, (40, BODEN - 2), -1)])
    g = gelenke("seite", p)
    return hal(huefte=hu, t=L(6, 10, x), f1=90, f2=110, bein=[(1, (72, BODEN), -1), (2, (40, BODEN - 2), -1)],
               arm=[(1, (91, g["S0"][1] + 2), -1), (2, (91, g["S0"][1] + 3), -1)])


arch("m_sprunggelenk", "seite", m_sprunggelenk, dauer=1.6, szene=[("linie", (94, 10), (94, 104), 3.0, "dunkel")])


def m_armschwung_ueber(x):
    o = L(160, -20, x)
    return hal(fuss=(1, 54), o=o, u=o)


arch("m_armschwung_ueber", "seite", m_armschwung_ueber, dauer=2.0)


def m_wandengel(x):
    return hal("vorn", fuss=(1, 66), o1=L(112, 30, x), u1=L(4, 20, x))


arch("m_wandengel", "vorn", m_wandengel, dauer=2.2)


def m_kopfnicken(x):
    return hal(fuss=(1, 55), k=L(-28, 28, x), o=176, u=176)


arch("m_kopfnicken", "seite", m_kopfnicken, dauer=2.0)


def m_rumpfdrehen(x):
    return hal(fuss=(1, 55), o1=90, u1=90, o2=270, u2=270, af=L(1.0, 0.15, x), k=0)


arch("m_rumpfdrehen", "seite", m_rumpfdrehen, dauer=1.2)


def m_seitbeuge(x):
    t = L(-20, 20, x)
    p = hal("vorn", fuss=(1, 66), t=t)
    g = gelenke("vorn", p)
    return hal("vorn", fuss=(1, 66), t=t, k=t * 0.3, arm=[(1, (g["H"][0] + 9, g["H"][1] - 2), -1), (2, (g["H"][0] - 9, g["H"][1] - 2), 1)])


arch("m_seitbeuge", "vorn", m_seitbeuge, dauer=2.0)


def m_schulterkreisen(x):
    w = 360 * x
    return hal(fuss=(1, 55), z=1.6 * COS(w), o=182 + 10 * SIN(w), u=182 + 8 * SIN(w))


arch("m_schulterkreisen", "seite", m_schulterkreisen, dauer=1.0, schluessel=13, zyklisch=True)


def m_tor(x):
    kw = dict(sym=False, s1=L(150, 96, x), w1=L(180, 176, x), s2=-180, w2=-180, o2=-176, u2=-176)
    p = hal("vorn", fuss=(2, 54), **kw)
    g = gelenke("vorn", p)
    return hal("vorn", fuss=(2, 54), **kw,
               arm=[(1, (g["H"][0] + 9, g["H"][1] - 2), -1), (2, (g["H"][0] - 9, g["H"][1] - 2), 1)])


arch("m_tor", "vorn", m_tor, dauer=1.6)


def _breit(x, hx, hy, fl=40.0, fr=80.0):
    p = hal("vorn", huefte=(hx, hy), bein=[(1, (fr, BODEN_V), -1), (2, (fl, BODEN_V), 1)])
    g = gelenke("vorn", p)
    return hal("vorn", huefte=(hx, hy), bein=[(1, (fr, BODEN_V), -1), (2, (fl, BODEN_V), 1)],
               arm=[(1, (g["S0"][0] + 2, g["S0"][1] + 8), -1), (2, (g["S0"][0] - 2, g["S0"][1] + 8), 1)])


arch("m_kosaken", "vorn", lambda x: _breit(x, L(60, 74, x), L(58, 76, x), 38, 84), dauer=1.8)
arch("m_seitausfall", "vorn", lambda x: _breit(x, L(60, 70, x), L(58, 68, x), 42, 80), dauer=1.6)
arch("m_sumo", "vorn", lambda x: _breit(x, 60, L(58, 72, x), 44, 76), dauer=1.6)


def m_ausfall_ueberkopf(x):
    hy = L(56.9, 70, x)
    return hal(huefte=(56, hy), t=L(0, -4, x), f1=90, f2=L(110, 130, x), o=L(178, 2, x), u=L(178, 2, x),
               bein=[(1, (72, BODEN), -1), (2, (36, BODEN - L(0, 4, x)), -1)])


arch("m_ausfall_ueberkopf", "seite", m_ausfall_ueberkopf, dauer=1.8)


def m_spiderman(x):
    g0 = gelenke("seite", _stuetz_hoch())
    ziel = (L(g0["A1"][0], g0["S0"][0] - 5, x), L(g0["A1"][1], BODEN, x))
    return _stuetz_hoch(hy=L(81, 86, x), bein=[(1, ziel, 1)], f1=L(200, 90, x))


arch("m_spiderman", "seite", m_spiderman, dauer=1.8)


def m_hund_dyn(x):
    hand, fuss = (78.0, 102.3), (10.0, BODEN)
    hu = (L(50, 33, x), L(81, 64, x))
    t = L(63, 125, x)
    return hal(huefte=hu, t=t, k=L(0, 30, x), f=L(200, 120, x), bein=[(1, fuss, 1), (2, (fuss[0] + 1, fuss[1]), 1)],
               arm=[(1, hand, -1), (2, (hand[0] + 1, hand[1]), -1)])


arch("m_hund_dyn", "seite", m_hund_dyn, dauer=2.2)


def m_buch(x):
    # Arme weit öffnen und vor der Brust überkreuzen (Brust und oberer Rücken)
    return hal("vorn", fuss=(1, 66), sym=False, o1=L(92, 140, x), u1=L(92, 268, x), o2=L(-92, -136, x), u2=L(-92, -262, x))


arch("m_buch", "vorn", m_buch, dauer=1.4)


def m_handgelenk_vf(x):
    g0 = gelenke("seite", hal(t=74, s=180, w=270, f=270, punkt=("K1", (40, 101.5))))
    hand = g0["S0"][0] + 1
    return hal(t=74, s=L(180, 158, x), w=270, f=270, punkt=("K1", (40, 101.5)), arm=[(1, (hand, 102.2), 1), (2, (hand + 1, 102.2), 1)])


arch("m_handgelenk_vf", "seite", m_handgelenk_vf, dauer=2.0)


# ---------- Aufwärmen: Aktivieren ----------
def m_rudern_frei(x):
    return hal(fuss=(1, 52), t=L(4, 0, x), o=L(92, 205, x), u=L(92, 86, x))


arch("m_rudern_frei", "seite", m_rudern_frei, dauer=1.4)


def m_yheben(x):
    return hal(fuss=(1, 52), t=0, o=L(176, 12, x), u=L(176, 12, x))


arch("m_yheben", "seite", m_yheben, dauer=1.6)


def m_skapula(x):
    return _stuetz_hoch(z=L(-1.8, 1.8, x), hy=L(81.5, 80.5, x))


arch("m_skapula", "seite", m_skapula, dauer=1.4)


def m_halo(x):
    w = 360 * x
    hand = (60 + 12 * SIN(w), 16 + 7 * COS(w))
    return hal("vorn", fuss=(1, 66), k=0, arm=[(1, (hand[0] + 1, hand[1]), -1), (2, (hand[0] - 1, hand[1]), 1)])


arch("m_halo", "vorn", m_halo, dauer=2.0, schluessel=13, zyklisch=True, punkte=H2)


def m_latzug_frei(x):
    return hal("vorn", fuss=(1, 66), o1=L(18, 118, x), u1=L(12, 10, x))


arch("m_latzug_frei", "vorn", m_latzug_frei, dauer=1.6)


def m_huepfer(x):
    return hal(huefte=(55, 57.3 - 2.0 * x), f=L(96, 128, x), o=L(186, 168, x), u=L(186, 160, x), s=L(176, 182, x), w=L(184, 178, x))


arch("m_huepfer", "seite", m_huepfer, dauer=0.4)


# ---------- Dehnen (Mobil 2) ----------
def m_d_taube(x):
    hu = (52.0, 86.0)
    t = L(8, 72, x)
    kw = dict(huefte=hu, t=t, k=L(0, 20, x), sym=False, s1=130, w1=262, f1=262, f2=270, bein=[(2, (8, BODEN - 1), 1)])
    g = gelenke("seite", hal(**kw))
    hand = (L(g["S0"][0] + 2, 94, x), 102.3)
    return hal(**kw, arm=[(1, hand, -1), (2, (hand[0] + 1, hand[1]), -1)])


arch("m_d_taube", "seite", m_d_taube, dauer=3.0)


def m_d_hund(x):
    hand, fuss = (78.0, 102.3), (10.0, BODEN)
    hu = (L(34, 31, x), L(65, 62, x))
    return hal(huefte=hu, t=L(124, 132, x), k=30, f=L(120, 100, x), bein=[(1, fuss, 1), (2, (fuss[0] + 1, fuss[1]), 1)],
               arm=[(1, hand, -1), (2, (hand[0] + 1, hand[1]), -1)])


arch("m_d_hund", "seite", m_d_hund, dauer=3.0)


def m_d_sphinx(x):
    t = L(76, 62, x)
    kw = dict(t=t, s=270, w=270, f=270, k=L(-4, -24, x), punkt=("H", (46, 98)))
    g = gelenke("seite", hal(**kw))
    return hal(**kw, arm=[(1, (g["S0"][0] + 13, 102.3), 1), (2, (g["S0"][0] + 14, 102.3), 1)])


arch("m_d_sphinx", "seite", m_d_sphinx, dauer=3.0)
arch("m_d_seitausfall", "vorn", lambda x: _breit(x, L(62, 73, x), L(60, 73, x), 38, 84), dauer=3.0)


def m_d_frosch(x):
    # Unterarme am Boden, Knie weit (von der Seite), Po sinkt nach hinten
    t = L(92, 100, x)
    kw = dict(t=t, s=L(176, 150, x), w=270, f=270, k=-10, punkt=("K1", (46, 101.5)))
    g = gelenke("seite", hal(**kw))
    return hal(**kw, arm=[(1, (g["S0"][0] + 14, 102.3), 1), (2, (g["S0"][0] + 15, 102.3), 1)])


arch("m_d_frosch", "seite", m_d_frosch, dauer=3.0)


def m_d_vorbeuge_sitz(x):
    t = L(6, 66, x)
    return hal(huefte=(40, 97.5), t=t, k=L(0, 20, x), s=90, w=90, f=0, arm=[(1, (L(70, 88, x), 94), -1), (2, (L(71, 89, x), 94), -1)])


arch("m_d_vorbeuge_sitz", "seite", m_d_vorbeuge_sitz, dauer=3.0)


def m_d_graetsche(x):
    t = L(0, -26, x)
    return hal("vorn", huefte=(60, 96), t=t, s1=96, w1=96, s2=-96, w2=-96, o1=L(150, -20, x) + t, u1=L(150, -40, x) + t,
               o2=L(-150, -150, x), u2=L(-150, -170, x), sym=False)


arch("m_d_graetsche", "vorn", m_d_graetsche, dauer=3.0)


def m_d_beinbeuger_liegen(x):
    s = L(70, 4, x)
    kw = dict(h=(52, 97.5), s1=s, w1=s, f1=s - 90, s2=90, w2=90, f2=0)
    g = gelenke("seite", _liegen(**kw))
    ziel = (g["K1"][0] + 1, g["K1"][1] + 4)
    return _liegen(**kw, arm=[(1, ziel, 1), (2, (ziel[0] + 1, ziel[1] + 1), 1)])


arch("m_d_beinbeuger_liegen", "seite", m_d_beinbeuger_liegen, dauer=3.0)


def m_d_quad_seitlage(x):
    # Bauchlage, Kopf rechts: Ferse zum Po, Hand fasst den Fuß
    kw = dict(t=88, s=270, w=270, f=270, sym=False, w1=L(300, 372, x), f1=L(210, 282, x), k=-10, punkt=("H", (48, 98)), o2=93, u2=93)
    g = gelenke("seite", hal(**kw))
    return hal(**kw, arm=[(1, (g["A1"][0] + 0.5, g["A1"][1] - 0.5), 1)])


arch("m_d_quad_seitlage", "seite", m_d_quad_seitlage, dauer=3.0)


def m_d_hocke(x):
    return hal(fuss=(1, 56), t=L(36, 28, x), k=-10, s=L(104, 88, x), w=L(204, 212, x), f=90, o=L(140, 128, x), u=L(40, 24, x))


arch("m_d_hocke", "seite", m_d_hocke, dauer=3.0)


def m_d_waden_stufe(x):
    return hal(punkt=("T1", (72, 89.6)), f=L(92, 62, x), o=176, u=176, t=2)


arch("m_d_waden_stufe", "seite", m_d_waden_stufe, dauer=3.0, szene=[("kasten", (66, 90, 104, 104))])


def m_d_schienbein(x):
    knie = (62.0, 101.5)
    t = L(4, -24, x)
    kw = dict(t=t, k=L(0, -8, x), s=L(102, 96, x), w=270, f=270, punkt=("K1", knie))
    g = gelenke("seite", hal(**kw))
    return hal(**kw, arm=[(1, (g["H"][0] - 11, 102.3), -1), (2, (g["H"][0] - 12, 102.3), -1)])


arch("m_d_schienbein", "seite", m_d_schienbein, dauer=3.0)


def m_d_drehsitz(x):
    kw = dict(huefte=(46, 97.5), t=L(2, -6, x), sym=False, s1=L(52, 36, x), w1=162, f1=90, s2=90, w2=90, f2=0, k=L(0, -14, x))
    g = gelenke("seite", hal(**kw))
    return hal(**kw, arm=[(1, (g["K1"][0] + 1, g["K1"][1] + 2), 1), (2, (g["H"][0] - 12, 102.3), -1)])


arch("m_d_drehsitz", "seite", m_d_drehsitz, dauer=3.0)


def m_d_figur4(x):
    return hal(fuss=(2, 54), t=L(4, 32, x), k=-6, sym=False, s2=L(176, 146, x), w2=L(184, 204, x), f2=90,
               s1=L(150, 102, x), w1=L(210, 268, x), f1=L(120, 180, x), o=L(150, 110, x), u=L(140, 100, x))


arch("m_d_figur4", "seite", m_d_figur4, dauer=3.0)


def m_d_couch(x):
    knie = (36.0, 101.5)
    hx = L(48, 40, x)
    dx = hx - knie[0]
    hy = knie[1] - math.sqrt(max(L_OS * L_OS - dx * dx, 1))
    s2 = winkel_zu((hx, hy), knie)
    return hal(huefte=(hx, hy), t=L(24, 2, x), s2=s2, w2=4, f2=4, bein=[(1, (76, BODEN), -1)], o=L(150, 176, x), u=L(110, 176, x))


arch("m_d_couch", "seite", m_d_couch, dauer=3.0, szene=[("linie", (31, 50), (31, 104), 3.0, "dunkel")])


def m_d_halbmond(x):
    t = L(0, -22, x)
    return hal("vorn", fuss=(1, 66), t=t, k=t * 0.4, sym=False, o1=t + 8, u1=t + 2, o2=t - 8, u2=t - 2)


arch("m_d_halbmond", "vorn", m_d_halbmond, dauer=3.0)


def m_d_haende_ruecken(x):
    o = L(194, 224, x)
    return hal(fuss=(1, 55), t=L(0, 8, x), k=L(0, -12, x), o=o, u=o + 4)


arch("m_d_haende_ruecken", "seite", m_d_haende_ruecken, dauer=3.0)


def m_d_lat_wand(x):
    t = L(36, 86, x)
    return hal(fuss=(1, 52), t=t, k=L(0, 10, x), s=L(176, 166, x), w=184, arm=[(1, (93, L(56, 58, x)), -1), (2, (93, L(57, 59, x)), -1)])


arch("m_d_lat_wand", "seite", m_d_lat_wand, dauer=3.0, szene=[("linie", (96, 10), (96, 104), 3.0, "dunkel")])


def m_d_lat_bank(x):
    t = L(72, 100, x)
    return hal(t=t, k=L(0, 20, x), s=180, w=270, f=270, punkt=("K1", (38, 101.5)), arm=[(1, (96, 81), -1), (2, (97, 81), -1)])


arch("m_d_lat_bank", "seite", m_d_lat_bank, dauer=3.0, szene=[("kasten", (86, 82, 112, 104))])


def m_d_faden(x):
    return _vierfuessler(t=L(74, 90, x), k=L(0, 30, x), o2=L(176, 262, x), u2=L(176, 266, x))


arch("m_d_faden", "seite", m_d_faden, dauer=3.0)


def m_d_schulter_innen(x):
    return hal(fuss=(1, 55), o1=L(194, 204, x), u1=L(330, 356, x), o2=176, u2=176, k=-4)


arch("m_d_schulter_innen", "seite", m_d_schulter_innen, dauer=3.0)


def m_d_nacken_vor(x):
    k = L(0, 42, x)
    g = gelenke("seite", hal(fuss=(1, 55), k=k))
    # Hände am Hinterkopf, Ellbogen zeigen nach vorn (beuge 1); mit -1 war der Ellbogen überstreckt und die Hände vor dem Gesicht.
    return hal(fuss=(1, 55), k=k, arm=[(1, (g["KOPF"][0] - 3, g["KOPF"][1] - 3), 1), (2, (g["KOPF"][0] - 4, g["KOPF"][1] - 3), 1)])


arch("m_d_nacken_vor", "seite", m_d_nacken_vor, dauer=3.0)


def m_d_rueckbeuge(x):
    t = L(0, -20, x)
    g = gelenke("seite", hal(fuss=(1, 55), t=t))
    return hal(fuss=(1, 55), t=t, k=L(0, -18, x), arm=[(1, (g["H"][0] - 6, g["H"][1] - 4), 1), (2, (g["H"][0] - 7, g["H"][1] - 4), 1)])


arch("m_d_rueckbeuge", "seite", m_d_rueckbeuge, dauer=3.0)


def m_d_unterarm_boden(x):
    kw = dict(t=72, s=L(176, 190, x), w=270, f=270, punkt=("K1", (40, 101.5)), k=-6)
    g = gelenke("seite", hal(**kw))
    return hal(**kw, arm=[(1, (g["S0"][0] - 3, 102.3), 1), (2, (g["S0"][0] - 2, 102.3), 1)])


arch("m_d_unterarm_boden", "seite", m_d_unterarm_boden, dauer=3.0)


def m_d_baby(x):
    kw = dict(h=(60, 97.5), s=L(10, -36, x), w=L(60, 6, x), f=L(150, 90, x), k=-10)
    g = gelenke("seite", _liegen(**kw))
    return _liegen(**kw, arm=[(1, (g["A1"][0], g["A1"][1] + 1), 1), (2, (g["A2"][0] + 1, g["A2"][1] + 1), 1)])


arch("m_d_baby", "seite", m_d_baby, dauer=3.0)


def m_d_knie_brust(x):
    kw = dict(h=(58, 97.5), s=L(24, -20, x), w=L(120, 100, x), f=L(170, 190, x), k=-8)
    g = gelenke("seite", _liegen(**kw))
    return _liegen(**kw, arm=[(1, (g["K1"][0] + 3, g["K1"][1] + 4), 1), (2, (g["K2"][0] + 4, g["K2"][1] + 4), 1)])


arch("m_d_knie_brust", "seite", m_d_knie_brust, dauer=3.0)


def m_d_katzenbuckel(x):
    kw = dict(fuss=(1, 52), t=L(30, 48, x), k=L(0, 40, x), s=164, w=192)
    g = gelenke("seite", hal(**kw))
    return hal(**kw, arm=[(1, (g["K1"][0] + 2, g["K1"][1]), -1), (2, (g["K1"][0] + 3, g["K1"][1]), -1)])


arch("m_d_katzenbuckel", "seite", m_d_katzenbuckel, dauer=3.0)


def m_d_zehen(x):
    kw = dict(t=L(10, 0, x), s=L(160, 128, x), w=262, f=L(200, 180, x), punkt=("K1", (60, 101.5)))
    g = gelenke("seite", hal(**kw))
    return hal(**kw, arm=[(1, (g["K1"][0] - 3, g["K1"][1] - 6), 1), (2, (g["K1"][0] - 4, g["K1"][1] - 6), 1)])


arch("m_d_zehen", "seite", m_d_zehen, dauer=3.0)


def m_d_brust_hoch(x):
    o = L(214, 232, x)
    return hal(fuss=(1, 60), t=L(0, 8, x), o1=o, u1=o + 120, o2=176, u2=176)


arch("m_d_brust_hoch", "seite", m_d_brust_hoch, dauer=3.0, szene=[("linie", (40, 10), (40, 104), 3.0, "dunkel")])


def m_d_beine_wand(x):
    return _liegen(h=(54, 97.5), s=L(6, 1, x), w=L(-6, 1, x), f=L(70, 90, x), o=L(-90, -60, x), u=L(-90, -60, x))


arch("m_d_beine_wand", "seite", m_d_beine_wand, dauer=3.0, szene=[("linie", (66, 30), (66, 104), 3.0, "dunkel")])


# ---------- Stabilisierung (Mobil 2) ----------
def _unterarm(knie=False, **extra):
    """Unterarmstütz, Kopf rechts: Ellbogen senkrecht unter der Schulter. knie: auf den Knien statt den Zehen."""
    def fig(n):
        if knie:
            kw = dict(t=90 - n, s=270 - n - 22, w=270, f=270, k=-10, o=180, u=90, punkt=("K1", (30, 101.5)))
        else:
            kw = dict(t=90 - n, s=270 - n, w=270 - n, f=190, k=-10, o=180, u=90, punkt=("T1", (12, 103.5)))
        kw.update(extra)
        return kw
    lo, hi = 2.0, 40.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if gelenke("seite", hal(**fig(mid)))["E1"][1] > 101.2:
            lo = mid
        else:
            hi = mid
    return hal(**fig((lo + hi) / 2))


arch("m_unterarm_knie", "seite", lambda x: _unterarm(True, k=L(-8, -12, x)), dauer=3.0)
arch("m_stuetz_hoch", "seite", lambda x: _stuetz_hoch(hy=L(81.5, 80.5, x), k=L(0, -4, x)), dauer=3.0)


def m_stuetz_tippen(x):
    a1, a2 = _wechsel(x)
    g = gelenke("seite", _stuetz_hoch())
    hand = g["S0"][0] + 1.0
    # Die Hand tippt vorn an die Brust/Schulter der Gegenseite. Immer dieselbe Knickrichtung (beuge 1 = normale
    # Ellbogenbeugung); früher wechselte sie mitten in der Bewegung, dadurch drehte sich der Unterarm einmal im Kreis.
    z1 = (L(hand, g["S0"][0] + 2, a1), L(102.3, g["S0"][1] + 6, a1))
    z2 = (L(hand + 1, g["S0"][0] + 3, a2), L(102.3, g["S0"][1] + 6, a2))
    return hal(huefte=(50, 81), t=63, s=243, w=243, f=200, arm=[(1, z1, 1), (2, z2, 1)])


arch("m_stuetz_tippen", "seite", m_stuetz_tippen, dauer=1.6, schluessel=13, zyklisch=True)


def m_unterarm_bein(x):
    p = _unterarm()
    p = list(p)
    p[IX["s1"]] = p[IX["s1"]] + 16 * x
    p[IX["w1"]] = p[IX["w1"]] + 16 * x
    return p


arch("m_unterarm_bein", "seite", m_unterarm_bein, dauer=2.0)


def _seitstuetz_knie(x, top=None):
    ell = (88.0, 101.2)
    knick = L(14, 0, x)
    def fig(t):
        kw = dict(t=t, s=t + 180 - knick, w=t + 250 - knick, o1=180, u1=90, punkt=("E1", ell), sym=False, o2=t - 30, u2=t - 30)
        if top is not None:
            kw["o2"], kw["u2"] = top
        return hal("vorn", **kw)
    lo, hi = 20.0, 89.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if gelenke("vorn", fig(mid))["K1"][1] > 100.0:
            lo = mid
        else:
            hi = mid
    return fig((lo + hi) / 2)




def m_seitstuetz_dreh(x):
    p = list(m_seitstuetz(1.0))
    t = p[IX["t"]]
    p[IX["o2"]] = L(t - 40, t + 150, x)
    p[IX["u2"]] = L(t - 40, t + 160, x)
    return p


arch("m_seitstuetz_dreh", "vorn", m_seitstuetz_dreh, dauer=2.2)


def m_rueckstuetz(x):
    t = L(-30, -70, x)
    hu = (50, L(96, 84, x))
    g = gelenke("seite", hal(huefte=hu, t=t))
    return hal(huefte=hu, t=t, k=L(0, 20, x), f=0, bein=[(1, (92, BODEN), 1), (2, (93, BODEN), 1)],
               arm=[(1, (g["S0"][0] - 2, 102.3), 1), (2, (g["S0"][0] - 1, 102.3), 1)])


arch("m_rueckstuetz", "seite", m_rueckstuetz, dauer=2.4)


def m_deadbug_leicht(x):
    a1, a2 = _wechsel(x)
    return _liegen(s1=L(4, 72, a1), w1=L(92, 80, a1), f1=L(150, 170, a1), s2=L(4, 72, a2), w2=L(92, 80, a2), f2=L(150, 170, a2),
                   o=4, u=4, k=-6)


arch("m_deadbug_leicht", "seite", m_deadbug_leicht, dauer=2.4, schluessel=13, zyklisch=True)


def m_fersentippen(x):
    a1, a2 = _wechsel(x)
    return _liegen(s1=L(4, 26, a1), w1=L(92, 160, a1), f1=L(150, 100, a1), s2=L(4, 26, a2), w2=L(92, 160, a2), f2=L(150, 100, a2),
                   o=96, u=96, k=-6)


arch("m_fersentippen", "seite", m_fersentippen, dauer=2.0, schluessel=13, zyklisch=True)


def m_hollow_schaukel(x):
    w = SIN(360 * x)
    return _liegen(t=-80 + 6 * w, s=74 + 6 * w, w=74 + 6 * w, f=160, o=-96 + 6 * w, u=-96 + 6 * w, k=12, h=(56, 98 + 0.6 * abs(w)))


arch("m_hollow_schaukel", "seite", m_hollow_schaukel, dauer=1.2, schluessel=13, zyklisch=True)


def m_baerenstand(x):
    return _vierfuessler(t=74, s=180, w=270, f=200, knie_x=40 + 0 * x, k=-6) if x == 0 else _baer(x)


def _baer(x):
    knie = (40.0, L(101.5, 97.0, x))
    p = hal(t=74, s=180, w=270, f=L(270, 200, x), punkt=("K1", knie))
    g = gelenke("seite", p)
    return hal(t=74, s=180, w=270, f=L(270, 200, x), punkt=("K1", knie), arm=[(1, (g["S0"][0] + 0.5, 102.2), 1), (2, (g["S0"][0] + 1.5, 102.2), 1)])


arch("m_baerenstand", "seite", _baer, dauer=3.0)


def m_birddog_ellbogen(x):
    return _vierfuessler(t=74, k=L(0, 20, x), o1=L(86, 196, x), u1=L(86, 150, x), s2=L(268, 128, x), w2=L(270, 262, x), f2=L(360, 300, x))


arch("m_birddog_ellbogen", "seite", m_birddog_ellbogen, dauer=2.0)


def m_schwimmer(x):
    w = SIN(360 * x)
    return hal(t=80, s1=276 + 8 * w, w1=278 + 8 * w, s2=276 - 8 * w, w2=278 - 8 * w, f=300, o1=82 - 10 * w, u1=82 - 10 * w,
               o2=82 + 10 * w, u2=82 + 10 * w, k=-14, punkt=("H", (50, 98)))


arch("m_schwimmer", "seite", m_schwimmer, dauer=1.0, schluessel=13, zyklisch=True)


def m_schneeengel(x):
    # Bauchlage von oben gesehen (wie Y-T-W als Rückansicht): gestreckte Arme knapp über dem Boden von über dem Kopf
    # seitlich bis zur Hüfte. Vorher Seitenansicht, da schwang der Arm scheinbar zur Decke.
    o = L(20, 165, x)
    return hal("hinten", fuss=(1, 66), o1=o, u1=o)


arch("m_schneeengel", "hinten", m_schneeengel, dauer=2.4)


def m_band_diagonal(x):
    return hal("vorn", fuss=(1, 66), sym=False, o1=L(200, 40, x), u1=L(200, 40, x), o2=L(20, -140, x), u2=L(20, -140, x))


arch("m_band_diagonal", "vorn", m_band_diagonal, dauer=1.6)
arch("m_wand_w", "vorn", lambda x: m_wandengel(0.12 * x), dauer=3.0)


def m_wand_plus(x):
    t = 22
    p = hal(fuss=(1, 46), t=t, s=158, w=158)
    g = gelenke("seite", p)
    wand = g["S0"][0] + 32
    return hal(fuss=(1, 46), t=t, s=158, w=158, z=L(-1.6, 1.6, x), arm=[(1, (wand, g["S0"][1] + 1), -1), (2, (wand, g["S0"][1] + 2), -1)])


_WAND_PLUS = round(gelenke("seite", hal(fuss=(1, 46), t=22, s=158, w=158))["S0"][0] + 33.5, 1)
arch("m_wand_plus", "seite", m_wand_plus, dauer=1.6, szene=[("linie", (_WAND_PLUS, 10), (_WAND_PLUS, 104), 3.0, "dunkel")])


def m_koffer(x):
    w = 360 * x
    a = SIN(w)
    return hal(huefte=(55, 57.6), sym=False, s1=180 + 16 * a, w1=180 + 16 * a + 8 * max(0, -a), s2=180 - 16 * a, w2=180 - 16 * a + 8 * max(0, a),
               f1=90 + 10 * a, f2=90 - 10 * a, o1=178, u1=178, o2=176 - 14 * a, u2=170 - 16 * a)


arch("m_koffer", "seite", m_koffer, dauer=1.1, schluessel=13, zyklisch=True, punkte=H1)


def m_bruecke_einbein(x):
    t = L(-90, -112, x)
    kw = dict(t=t, k=-6, sym=False, s1=t + 180, w1=t + 180, f1=t + 180 - 80, o=96, u=96, f2=90, punkt=("S0", (26, 96.5)))
    return hal(**kw, s2=L(40, 72, x), w2=L(165, 172, x))


arch("m_bruecke_einbein", "seite", m_bruecke_einbein, dauer=2.0)


def _seitlage(**kw):
    """Seitlage von vorn gesehen, Kopf links, oberes Bein = Bein 1."""
    base = dict(huefte=(64, 90), t=-90, sym=False, o2=-90, u2=10, o1=160, u1=110, k=10)
    base.update(kw)
    return hal("vorn", **base)


def m_muschel(x):
    return _seitlage(s1=L(118, 70, x), w1=L(220, 190, x), s2=120, w2=220, os=0.75)


arch("m_muschel", "vorn", m_muschel, dauer=1.8)


def m_bein_seitlage(x):
    return _seitlage(s1=L(92, 56, x), w1=L(92, 56, x), s2=92, w2=92)


arch("m_bein_seitlage", "vorn", m_bein_seitlage, dauer=1.8)


def m_hydrant(x):
    return _vierfuessler(t=74, os=1.0, s2=L(180, 150, x), w2=270, f2=270) if False else _hydrant(x)


def _hydrant(x):
    p = list(_vierfuessler(t=74))
    p = p + [1.0] * (18 - len(p))
    p[IX["s2"]] = L(180, 196, x)
    p[17] = L(1.0, 0.45, x)
    return p


arch("m_hydrant", "seite", _hydrant, dauer=1.8)


def m_einbein_kreuzheben(x):
    t = L(0, 82, x)
    s = L(180, 262, x)
    return hal(fuss=(2, 52), t=t, k=-6, sym=False, s2=L(178, 170, x), w2=L(182, 186, x), s1=s, w1=s, f1=s - 90, o=180, u=180)


arch("m_einbein_kreuzheben", "seite", m_einbein_kreuzheben, dauer=2.4)


def m_einbein_greifen(x):
    return hal(fuss=(2, 50), t=L(0, 30, x), sym=False, s2=L(178, 150, x), w2=L(182, 204, x), s1=L(176, 120, x), w1=L(178, 128, x),
               f1=L(90, 60, x), o=L(176, 100, x), u=L(176, 100, x))


arch("m_einbein_greifen", "seite", m_einbein_greifen, dauer=2.4)


def m_tandem(x):
    w = SIN(360 * x)
    return hal(huefte=(55 + 0.6 * w, 57.6), t=1.5 * w, sym=False, s1=174, w1=174, s2=186, w2=186, o=90, u=90, af=0.3)


arch("m_tandem", "seite", m_tandem, dauer=2.6, schluessel=9, zyklisch=True)


def m_stepdown(x):
    return hal(punkt=("A2", (52, 80.4)), t=L(4, 22, x), sym=False, s2=L(178, 146, x), w2=L(182, 204, x), f2=90,
               s1=L(170, 160, x), w1=L(176, 168, x), f1=100, o=L(170, 110, x), u=L(170, 100, x))


arch("m_stepdown", "seite", m_stepdown, dauer=2.2, szene=[("kasten", (34, 82, 60, 104))])


def m_split_iso(x):
    hy = L(66, 72, x)
    p = hal(huefte=(56, hy), t=0, f1=90, f2=130, bein=[(1, (72, BODEN), -1), (2, (36, BODEN - 4), -1)])
    g = gelenke("seite", p)
    return hal(huefte=(56, hy), t=0, f1=90, f2=130, bein=[(1, (72, BODEN), -1), (2, (36, BODEN - 4), -1)],
               arm=[(1, (g["H"][0] + 6, g["H"][1] - 2), 1), (2, (g["H"][0] + 5, g["H"][1] - 2), 1)])


arch("m_split_iso", "seite", m_split_iso, dauer=3.0)


def m_waden_einbein(x):
    return hal(huefte=(55, L(57.3, 53.6, x)), sym=False, f2=L(90, 132, x), s1=188, w1=290, f1=200, o=176, u=176)


arch("m_waden_einbein", "seite", m_waden_einbein, dauer=1.2)


def m_pallof_knie(x):
    knie = (40.0, 101.5)
    hx, hy = 48.0, 101.5 - math.sqrt(L_OS * L_OS - 64)
    s2 = winkel_zu((hx, hy), knie)
    return hal(huefte=(hx, hy), t=0, s2=s2, w2=270, f2=270, bein=[(1, (76, BODEN), -1)], o=L(160, 90, x), u=L(60, 90, x))


arch("m_pallof_knie", "seite", m_pallof_knie, dauer=1.8, punkte=H2, anker=(60, 74), art="BAND")


def m_unterarm_dreh(x):
    p = list(_unterarm())
    w = SIN(360 * x)
    p[1] += 2.5 * abs(w)
    p[IX["t"]] -= 2 * abs(w)
    p += [1.0] * (18 - len(p))
    p[17] = 1.0 - 0.25 * abs(w)
    return p


arch("m_unterarm_dreh", "seite", m_unterarm_dreh, dauer=2.4, schluessel=9, zyklisch=True)
