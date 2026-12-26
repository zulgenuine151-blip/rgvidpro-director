// 21 jenis perniagaan untuk UGC Ad. `use` = aksi babak, `rule` = had tuntutan iklan.
// Salinan yang sama ada dalam SwdBot-1/ugcBusinesses.ts.
export interface UgcBusiness { label: string; use: string; service?: boolean; rule?: string }

export const UGC_BUSINESSES: UgcBusiness[] = [
  {label: 'Makanan & Minuman', use: 'serving it fresh, taking the first bite or sip, steam and texture close-up, a happy reaction'},
  {label: 'Kecantikan & Penjagaan Diri', use: 'applying it to the skin, texture on fingertips, checking the look in the mirror'},
  {label: 'Fesyen & Aksesori', use: 'putting it on, turning, walking so the fabric or accessory moves, adjusting it in the mirror'},
  {label: 'Kesihatan & Suplemen', use: 'opening it, taking it as part of a daily routine, reading the label', rule: 'Never claim to cure, treat or guarantee results.'},
  {label: 'Elektronik & Gajet', use: 'switching it on, tapping, using its key features'},
  {label: 'Rumah & Dapur', use: 'placing it at home, using it for a daily chore or cooking, admiring the tidy result'},
  {label: 'Ibu, Bayi & Kanak-kanak', use: 'a parent using it with gentle care (no child faces in close-up), packing it for a family outing'},
  {label: 'Haiwan Peliharaan', use: 'a pet enjoying it, the owner using it with the pet'},
  {label: 'Hadiah, Kraf & Hobi', use: 'wrapping or crafting it by hand, giving it to someone, a delighted reaction'},
  {label: 'Sukan & Outdoor', use: 'exercising with it, using it outdoors, close-up of it in action'},
  {label: 'Salun, Spa & Wellness', use: 'staff welcoming a customer, performing the treatment, the customer admiring the result', service: true},
  {label: 'Klinik & Kesihatan Profesional', use: 'a professional greeting a visitor, explaining calmly at a consultation desk, walking through the clean premises', service: true, rule: 'Never claim to cure, treat or guarantee results.'},
  {label: 'Servis Rumah & Pembinaan', use: 'workers arriving with tools, doing the job on site, revealing the finished result', service: true},
  {label: 'Automotif & Bengkel', use: 'working on or cleaning the vehicle, walking around it, driving off smoothly', service: true},
  {label: 'Pendidikan & Latihan', use: 'an instructor teaching, learners practising, a learner showing new confidence', service: true},
  {label: 'Pelancongan & Acara', use: 'arriving at the venue, touring the space, guests enjoying the moment', service: true},
  {label: 'Hartanah & Kewangan', use: 'touring the property or reviewing documents, a consultation at the desk, a friendly handshake', service: true, rule: 'Never promise guaranteed profit, returns or approval.'},
  {label: 'Digital & Teknologi', use: 'opening the app or website on a phone or laptop, tapping through the key feature, reacting to the result', service: true},
  {label: 'Industri, Pertanian & B2B', use: 'the production line or farm at work, a worker checking quality, packing orders for delivery', service: true},
  {label: 'Komuniti & Organisasi', use: 'volunteers helping people, the team working together, a warm moment with the community', service: true},
  {label: 'Syarikat Pinjaman', use: 'checking the company licence on a phone, an officer explaining the repayment schedule, reading the agreement before signing', service: true, rule: 'Never promise guaranteed or instant approval, show piles of cash, or invent rates, licence numbers or borrower testimonials.'},
];

const SERVICE_NOTE = 'Service business: the reference image is its logo, premises or poster. Where a direction mentions the product, show the service or brand sign; never turn the logo into a physical product.';

export const BUSINESS_AUTO = "Auto (ikut produk)";
export const BUSINESS_OPTIONS = [BUSINESS_AUTO, ...UGC_BUSINESSES.map((b) => b.label)];
export function businessPrompt(label?: string): string {
  const b = UGC_BUSINESSES.find((x) => x.label === label);
  if (!b) return "";
  return `Typical moments to show: ${b.use}. ${b.service ? `${SERVICE_NOTE} ` : ""}${b.rule ? `${b.rule} ` : ""}`;
}
