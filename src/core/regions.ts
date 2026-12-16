/** Anatomical regions used to group exercises (patient library, body map, doctor panel). */
export type RegionId = 'diz' | 'hamstring' | 'kalca' | 'baldir' | 'core' | 'denge' | 'omuz' | 'dirsek';

export interface RegionDef {
  id: RegionId;
  label: string;
  short: string;
  description: string;
  /** Accent colour used for the region chip and body map. */
  color: string;
}

export const REGIONS: Record<RegionId, RegionDef> = {
  diz: { id: 'diz', label: 'Diz & Kuadriseps', short: 'Diz', description: 'Diz eklem hareket açıklığı ve ön uyluk (kuadriseps) kası', color: '#1f6fd1' },
  hamstring: { id: 'hamstring', label: 'Hamstring & Arka Uyluk', short: 'Hamstring', description: 'Arka uyluk kasları ve diz fleksiyonu', color: '#7a4fd6' },
  kalca: { id: 'kalca', label: 'Kalça & Gluteal Bölge', short: 'Kalça', description: 'Kalça çevresi ve gluteal kaslar', color: '#c2410c' },
  baldir: { id: 'baldir', label: 'Ayak Bileği & Baldır', short: 'Baldır', description: 'Ayak bileği hareketi, baldır kasları, dolaşım', color: '#0f8a6a' },
  core: { id: 'core', label: 'Core & Karın Bölgesi', short: 'Core', description: 'Gövde stabilizasyonu ve karın kasları', color: '#b7791f' },
  denge: { id: 'denge', label: 'Denge & Propriosepsiyon', short: 'Denge', description: 'Eklem pozisyon hissi, denge ve kontrol', color: '#be185d' },
  omuz: { id: 'omuz', label: 'Omuz & Üst Ekstremite', short: 'Omuz', description: 'Omuz eklemi', color: '#4b5563' },
  dirsek: { id: 'dirsek', label: 'Dirsek & Ön Kol', short: 'Dirsek', description: 'Dirsek eklemi', color: '#4b5563' },
};

/** Regions relevant to ACL reconstruction rehabilitation, in display order. */
export const ACL_REGIONS: RegionId[] = ['diz', 'hamstring', 'kalca', 'baldir', 'core', 'denge'];
