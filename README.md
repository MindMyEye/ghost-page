# Ghost_Page - Panel Sterowania z Modułami

Panel sterowania w stylu ASCII do szybkiego przekierowania użytkowników ze zbieraniem danych.

## Struktura Projektu

```
ghost_page/
├── public/                    # Publiczne pliki statyczne
│   ├── index.html            # Panel administracyjny (admin)
│   ├── redirect.html         # Strona przekierowania
│   ├── css/
│   │   └── style.css         # Style CSS (ciemny szary z białymi napisami)
│   └── js/
│       ├── admin.js          # Logika panelu administracyjnego
│       └── redirect.js       # Logika strony przekierowania
├── server.js                 # Node.js serwer Express
├── package.json              # Zależności npm
└── README.md                # Dokumentacja
```

## Moduły

### Moduł 1: Hardware & Geo IP Scanner
- Zbiera dane o urządzeniu i przeglądarce
- User Agent, IP, ISP, kraj
- Rozdzielczość ekranu, czas strefy, języki
- CPU cores, pamięć urządzenia

### Moduł 2: Cookie & Storage Dump
- Dump cookies z localStorage
- SessionStorage dump
- Referrer URL
- Page load time

### Moduł 3: Fake Credentials Spammer
- Dodaje fałszywe loginy i hasła do localStorage
- Symuluje logowanie różnych serwisów
- Konfigurowalne przez panel admina

### Moduł 4: Cookie Check on Redirect
- Sprawdza czy istnieje plik cookie przed przekierowaniem
- Jeśli jest - natychmiastowe przekierowanie bez zbierania danych
- Konfigurowalna nazwa i wartość cookie

## Uruchomienie lokalne

```bash
cd /home/mb/Documents/PlatformIO/Projects/ghost_page
npm install
npm start
```

Serwer będzie dostępny pod adresem: `http://localhost:3000`

- **Panel admina**: `http://localhost:3000/admin`
- **Strona przekierowania**: `http://localhost:3000/redirect.html`

## Wdrożenie na Render

1. Wypchnij projekt do repozytorium Git.
2. W Render utwórz **New > Blueprint** i wskaż repozytorium.
3. Render użyje `render.yaml`, `npm ci` oraz `npm start`.
4. Po wdrożeniu otwórz URL usługi:
   - `/admin` — panel administracyjny
   - `/redirect.html` — strona zbierania danych i przekierowania

`PORT` jest ustawiany przez Render automatycznie. Dane logów są przechowywane
w pamięci procesu, więc po restart lub redeploy logi zostają utracone.

## Użycie Panelu Administracyjnego

1. Otwórz panel admina w przeglądarce
2. Włącz/wyłącz moduły za pomocą przełączników `[ON/OFF]`
3. Konfiguruj ustawienia przekierowania:
   - Nazwa subdomeny
   - URL docelowy do przekierowania
4. Podglądaj logi z obiektami 000, 001, itd.
5. Kliknij w obiekt aby zobaczyć szczegóły zebrane dane

## Style

Panel ma ciemno szary styl (`#2a2a2a`) z białymi napisami (`#ffffff`). Wszystkie elementy klikalne są w nawiasach kwadratowych `[tekst]`.

## Logi

Logi zawierają:
- Obiekt 000, 001, 002... (nieskończona lista)
- Kliknięcie w obiekt wyświetla szczegóły podzielone na moduły
- Każda linia zawiera: numer obiektu, czas, dane zebrane

## Dane Zbierane

### Moduł 1 - Hardware & Geo
- User Agent String
- IP Address  
- ISP (Internet Service Provider)
- Country/Region
- Screen Resolution
- Timezone
- Languages
- CPU Cores
- Device Memory

### Moduł 2 - Cookies & Storage
- Document Cookies
- LocalStorage entries
- SessionStorage entries
- Referrer URL
- Page Load Time

### Moduł 3 - Fake Credentials
- Username
- Password
- Session ID
- Auth Token
- I inne symulowane dane logowania

### Moduł 4 - Cookie Check
- Sprawdza cookie przed przekierowaniem
- Jeśli cookie istnieje - natychmiastowe przekierowanie
- Konfigurowalna nazwa i wartość cookie

## Szybkie Przekierowanie

System jest zoptymalizowany do minimalnego opóźnienia:
- Dane zbierane równolegle podczas requestu
- Natychmiastowe przekierowanie po zakończeniu zbierania
- Opcja natychmiastowego przekierowania jeśli cookie istnieje (moduł 4)

## ⚠️ Disclaimer
This repository is for **educational and authorized testing purposes only**. The author is not responsible for any misuse of the information or code provided herein. Always obtain proper authorization before testing any system.
