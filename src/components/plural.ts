/** «1 zona», «6 zonas»: concordancia en vez de «zona(s)». */
export const plural = (n: number, singular: string, plur = `${singular}s`) => `${n.toLocaleString('es-CO')} ${n === 1 ? singular : plur}`
