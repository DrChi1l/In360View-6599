export const localSearchPages = {
  greenford: {
    title: "Inventory clerk in Greenford (UB6)",
    description: "Book check-in inventories, check-outs and mid-term rental inspections in Greenford and Perivale. See sample reports and get an instant estimate.",
    agencyNote: "Need a backup clerk for overlapping move-ins? Let us know the property postcode, inspection type and key collection arrangements.",
    esAgencyNote: "¿Necesita un inspector de apoyo cuando coinciden varias mudanzas? Indíquenos el código postal, el tipo de inspección y cómo recoger las llaves.",
  },
  ealing: {
    title: "Inventory clerk in Ealing",
    description: "Property inventories, check-outs and mid-term inspections for landlords and letting agents in Ealing, including Hanwell, Acton and Southall.",
    agencyNote: "Arrange an inspection around the handover. We can record condition and cleanliness room by room with photographs for the final report.",
    esAgencyNote: "Organice la inspección en torno a la entrega de llaves. Podemos documentar el estado y la limpieza de cada estancia con fotografías para el informe final.",
  },
  "high-wycombe": {
    title: "Inventory clerk in High Wycombe",
    description: "Book check-in inventories, check-outs and mid-term inspections for High Wycombe rentals. Compare prices and see sample photo-led reports.",
    agencyNote: "Tell us the property postcode and preferred date so we can confirm coverage and availability before you book.",
    esAgencyNote: "Indíquenos el código postal y la fecha deseada para que podamos confirmar la cobertura y la disponibilidad antes de reservar.",
  },
} as const;
export function getLocalSearchPage(area?: string) {
  return localSearchPages[area as keyof typeof localSearchPages];
}
