/* A mock-up runs in a frame of its own, cut off from this page: filled when its drawer opens, emptied when it closes */
document.addEventListener("click", event => {
  if (!event.target.closest("button[data-drawer]") || !drawer.open) return;
  for (const holder of $$("#drawer-body .frame")) {
    const source = document.getElementById("frame-" + holder.dataset.frame), frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.title = $("#drawer-body h2").textContent;
    frame.srcdoc = JSON.parse(source.textContent);
    holder.append(frame);
    drawer.classList.add("wide");
  }
});
drawer.addEventListener("close", () => $$("#drawer-body iframe").forEach(frame => frame.remove()));
