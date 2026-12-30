const saved = JSON.parse(sessionStorage.getItem('stylist') ?? 'null');
export const state = saved ?? { request: {}, looks: [], interpretation: null, warnings: [], index: 0, chosen: null };
export const saveState = () => sessionStorage.setItem('stylist', JSON.stringify(state));
