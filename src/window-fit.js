// Ajusta unas dimensiones de ventana para que quepan SIEMPRE dentro del área
// de trabajo del monitor (sin barra de tareas). © Sergio Moral
function fitBounds(b, area) {
  const width = Math.max(320, Math.min(Math.round(b.width || area.width), area.width));
  const height = Math.max(240, Math.min(Math.round(b.height || area.height), area.height));
  let x = Number.isFinite(b.x) ? Math.round(b.x) : area.x + Math.round((area.width - width) / 2);
  let y = Number.isFinite(b.y) ? Math.round(b.y) : area.y + Math.round((area.height - height) / 2);
  x = Math.min(Math.max(x, area.x), area.x + area.width - width);
  y = Math.min(Math.max(y, area.y), area.y + area.height - height);
  return { x, y, width: Math.min(width, area.width), height: Math.min(height, area.height) };
}
module.exports = { fitBounds };
