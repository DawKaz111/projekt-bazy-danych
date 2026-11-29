// types/models.ts

export type NazwaRoli = 'Widz' | 'Gracz' | 'Trener' | 'Organizator';

export interface Uzytkownik {
  id_uzytkownika: number;
  email: string;
  nick: string;
  imie: string;
  nazwisko: string;
  nazwa_roli: NazwaRoli;
  id_druzyny: number | null; // null, jeśli użytkownik nie należy do żadnej drużyny
}

export interface NadchodzacyMecz {
  id_meczu: number;
  data_rozpoczecia: string;
  etap: string;
  nazwa_turnieju: string;
  gospodarz: string;
  gosc: string;
}

export interface PozycjaTabeli {
  pozycja: number;
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
  rozegrane_mecze: number;
  wygrane: number;
  przegrane: number;
  punkty: number;
}

export interface StatystykaGracza {
  id_uzytkownika: number;
  nick: string;
  id_druzyny: number;
  nazwa_druzyny: string;
  zabojstwa: number;
  zgony: number;
  asysty: number;
}

export interface SzczegolyMeczu {
  id_meczu: number;
  status_meczu: 'Planowany' | 'W trakcie' | 'Zakonczony';
  etap: string;
  data_rozpoczecia: string;
  format_rozgrywek: string;
  kod_gry?: string;
  gospodarz: {
    id_druzyny: number;
    nazwa_druzyny: string;
    tag_druzyny: string;
    suma_zabojstw: number;
    suma_zgonow: number;
    suma_asyst: number;
  };
  gosc: {
    id_druzyny: number;
    nazwa_druzyny: string;
    tag_druzyny: string;
    suma_zabojstw: number;
    suma_zgonow: number;
    suma_asyst: number;
  };
  gracze: StatystykaGracza[];
}

export interface ZawodnikDruzyny {
  id_uzytkownika: number;
  nick: string;
  imie: string;
  nazwisko: string;
  nazwa_roli: 'Gracz' | 'Trener';
  pozycja: string;
  zabojstwa: number;
  zgony: number;
  asysty: number;
}

export interface SzczegolyDruzyny {
  id_druzyny: number;
  nazwa_druzyny: string;
  tag_druzyny: string;
  region: string;
  wygrane: number;
  przegrane: number;
  sklad: ZawodnikDruzyny[];
}