# TURNIEJKOWO — System zarządzania turniejami e-sportowymi

Aplikacja webowa do organizacji i obsługi turniejów e-sportowych z relacyjną bazą danych MySQL oraz dynamicznymi widokami zależnymi od roli użytkownika.

**Autorzy:** Wiktor Zgrzebny, Dawid Kaźmierczak

---

## Technologie

- **Framework:** Next.js 16 (App Router, Turbopack), React 19, TypeScript
- **Style:** Tailwind CSS 4
- **Baza danych i ORM:** MySQL + Prisma ORM (`@prisma/client`)

---

## Funkcjonalności

### Widz
- Przeglądanie harmonogramu 5 najbliższych meczów oraz wyników zakończonych spotkań (`/`).
- Publiczna tabela punktowa turnieju z automatycznym odświeżaniem co 2,5s (`/`).
- Podgląd profilu drużyny wraz z logo, bilansem wygranych/przegranych, winrate % i statystykami K/D/A składu (`/druzyny/[id]`).
- Podgląd szczegółów i statystyk meczu (`/mecze/[id]`).

### Gracz
- Dostęp do kodu/hasła lobby gry niestandardowej na stronie meczu (`/mecze/[id]`) wyłącznie dla uczestników danego spotkania i nie wcześniej niż 15 minut przed rozpoczęciem meczu.

### Trener
- Rejestracja/logowanie (`/logowanie`) oraz tworzenie drużyny z opcjonalnym logo z URL i weryfikacją graczy po nicku (`/druzyny/nowy`).
- Edycja danych i składu drużyny (`/druzyny/[id]/edytuj`).
- Zgłaszanie drużyny do planowanych turniejów i podgląd historii zgłoszeń (`/rejestracje`).
- Powiadomienia o akceptacji lub odrzuceniu zgłoszenia (wraz z powodem odrzucenia).
- Podgląd kodu do lobby meczowego dla meczów swojej drużyny (`/mecze/[id]`).

### Organizator
- Tworzenie turniejów z własnymi ustawieniami (format rozgrywek, mapa, limit drużyn) oraz pulą nagród (`/turnieje/nowy`).
- Edycja i usuwanie nagród przed oficjalnym rozpoczęciem turnieju (`/turnieje/nagrody`).
- Zarządzanie zgłoszeniami drużyn: akceptacja lub odrzucenie z opcjonalnym podaniem powodu (`/rejestracje`).
- Tworzenie meczów (`/mecze/nowy`) oraz zatwierdzanie wyników i statystyk K/D/A zawodników (`/mecze/[id]`).

---

## Model bazy danych (`prisma/schema.prisma`)

Schemat Prisma obejmuje 9 modeli:
- `Role`, `Uzytkownicy`
- `Druzyny`, `Ustawienia`, `Turnieje`
- `Rejestracje` (w tym `status_rejestracji` oraz `powod_odrzucenia`)
- `Mecze`, `Statystyki_meczu`, `Nagrody`

---

## Uruchomienie lokalne

### 1. Instalacja zależności
```bash
npm install
```

### 2. Konfiguracja zmiennych środowiskowych
Utwórz plik `.env` w katalogu głównym projektu i ustaw połączenie z bazą MySQL:
```env
DATABASE_URL="mysql://UZYTKOWNIK:HASLO@HOST:PORT/NAZWA_BAZY"
```

### 3. Synchronizacja bazy danych i seed ról
```bash
npx prisma generate
npx prisma db push
```
Aby dodać podstawowe role (`Widz`, `Gracz`, `Trener`, `Organizator`, `Administrator`), uruchom:
```bash
npx tsx prisma/seed.ts
```

### 4. Uruchomienie serwera deweloperskiego
```bash
npm run dev
```
Aplikacja będzie dostępna pod adresem [http://localhost:3000](http://localhost:3000).

---

## Główne endpointy API

- **Autoryzacja:** `POST /api/auth/register`, `POST /api/auth/login`
- **Turnieje i tabela:** `GET/POST /api/turnieje`, `GET /api/turnieje/[id]`, `GET /api/turnieje/[id]/tabela`
- **Drużyny i użytkownicy:** `GET/POST /api/druzyny`, `GET/PATCH /api/druzyny/[id]`, `GET /api/uzytkownicy/sprawdz`
- **Zgłoszenia:** `GET/POST /api/rejestracje`, `PATCH /api/rejestracje/[id]`
- **Mecze i wyniki:** `GET/POST /api/mecze`, `GET /api/mecze/nadchodzace`, `GET /api/mecze/[id]`, `POST /api/mecze/[id]/wynik`
- **Nagrody:** `GET/POST /api/nagrody`, `PATCH/DELETE /api/nagrody/[id]`
- **Stan aplikacji:** `GET /api/health`
