const STORAGE_KEY = "mind-flow-studio-state";
const SVG_NS = "http://www.w3.org/2000/svg";

const canvas = document.getElementById("mindmapCanvas");
const nodesLayer = document.getElementById("nodesLayer");
const edgesLayer = document.getElementById("edgesLayer");
const backgroundLayer = document.getElementById("backgroundLayer");
const statusLine = document.getElementById("statusLine");
const connectButton = document.getElementById("connectButton");
const exportButton = document.getElementById("exportButton");
const deleteButton = document.getElementById("deleteButton");
const pngImportInput = document.getElementById("pngImportInput");
const clearBackgroundButton = document.getElementById("clearBackgroundButton");

const controls = {
  nodeText: document.getElementById("nodeText"),
  fontSize: document.getElementById("fontSize"),
  nodeWidth: document.getElementById("nodeWidth"),
  nodeHeight: document.getElementById("nodeHeight"),
  fontWeight: document.getElementById("fontWeight"),
  fillColor: document.getElementById("fillColor"),
  strokeColor: document.getElementById("strokeColor"),
  textColor: document.getElementById("textColor"),
};

const nodePresets = {
  topic: {
    label: "Новая тема",
    width: 180,
    height: 100,
    style: { fill: "#fff3c4", stroke: "#1f2937", text: "#111827", fontSize: 20, fontWeight: 600 },
  },
  cloud: {
    label: "Облако",
    width: 190,
    height: 110,
    style: { fill: "#dbeafe", stroke: "#1d4ed8", text: "#1e3a8a", fontSize: 18, fontWeight: 600 },
  },
  circle: {
    label: "Идея",
    width: 140,
    height: 140,
    style: { fill: "#dcfce7", stroke: "#15803d", text: "#14532d", fontSize: 18, fontWeight: 600 },
  },
  diamond: {
    label: "Решение",
    width: 170,
    height: 110,
    style: { fill: "#fee2e2", stroke: "#b91c1c", text: "#7f1d1d", fontSize: 17, fontWeight: 700 },
  },
  text: {
    label: "Текстовый блок",
    width: 180,
    height: 80,
    style: { fill: "#ffffff", stroke: "#64748b", text: "#0f172a", fontSize: 18, fontWeight: 400 },
  },
};

const defaultState = {
  nodes: [
    {
      id: crypto.randomUUID(),
      type: "topic",
      x: 620,
      y: 180,
      width: 220,
      height: 110,
      text: "Главная идея",
      style: { fill: "#fff3c4", stroke: "#1f2937", text: "#111827", fontSize: 24, fontWeight: 700 },
    },
    {
      id: crypto.randomUUID(),
      type: "cloud",
      x: 280,
      y: 370,
      width: 200,
      height: 120,
      text: "Ветка 1",
      style: { fill: "#dbeafe", stroke: "#1d4ed8", text: "#1e3a8a", fontSize: 19, fontWeight: 600 },
    },
    {
      id: crypto.randomUUID(),
      type: "diamond",
      x: 920,
      y: 390,
      width: 200,
      height: 120,
      text: "Ветка 2",
      style: { fill: "#fee2e2", stroke: "#b91c1c", text: "#7f1d1d", fontSize: 18, fontWeight: 700 },
    },
  ],
  edges: [],
  backgroundImage: null,
};

defaultState.edges = [
  { id: crypto.randomUUID(), from: defaultState.nodes[0].id, to: defaultState.nodes[1].id },
  { id: crypto.randomUUID(), from: defaultState.nodes[0].id, to: defaultState.nodes[2].id },
];

let state = loadState();
let selected = { kind: null, id: null };
let dragState = null;
let connectMode = false;
let pendingConnectionFrom = null;

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return structuredClone(defaultState);
  }

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      throw new Error("Invalid state");
    }
    return {
      nodes: parsed.nodes,
      edges: parsed.edges,
      backgroundImage: parsed.backgroundImage || null,
    };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function setStatus(message) {
  statusLine.textContent = message;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getNode(id) {
  return state.nodes.find((node) => node.id === id) || null;
}

function setSelection(kind, id) {
  selected = { kind, id };
  render();
  syncControls();
}

function clearSelection() {
  selected = { kind: null, id: null };
  render();
  syncControls();
}

function syncControls() {
  const node = selected.kind === "node" ? getNode(selected.id) : null;

  const disabled = !node;
  Object.values(controls).forEach((control) => {
    control.disabled = disabled;
  });
  deleteButton.disabled = !selected.kind;

  if (!node) {
    controls.nodeText.value = "";
    return;
  }

  controls.nodeText.value = node.text;
  controls.fontSize.value = node.style.fontSize;
  controls.nodeWidth.value = node.width;
  controls.nodeHeight.value = node.height;
  controls.fontWeight.value = String(node.style.fontWeight);
  controls.fillColor.value = node.style.fill;
  controls.strokeColor.value = node.style.stroke;
  controls.textColor.value = node.style.text;
}

function addNode(type) {
  const preset = nodePresets[type];
  if (!preset) {
    return;
  }

  const offset = state.nodes.length * 18;
  const node = {
    id: crypto.randomUUID(),
    type,
    x: 520 + offset,
    y: 260 + offset,
    width: preset.width,
    height: preset.height,
    text: preset.label,
    style: { ...preset.style },
  };

  state.nodes.push(node);
  saveState();
  setSelection("node", node.id);
  setStatus(`Добавлен блок "${preset.label}".`);
}

function removeSelection() {
  if (!selected.kind) {
    return;
  }

  if (selected.kind === "node") {
    state.nodes = state.nodes.filter((node) => node.id !== selected.id);
    state.edges = state.edges.filter((edge) => edge.from !== selected.id && edge.to !== selected.id);
    setStatus("Блок удален вместе с его связями.");
  } else if (selected.kind === "edge") {
    state.edges = state.edges.filter((edge) => edge.id !== selected.id);
    setStatus("Связь удалена.");
  }

  saveState();
  clearSelection();
}

function createEdge(fromId, toId) {
  if (!fromId || !toId || fromId === toId) {
    return;
  }

  const exists = state.edges.some((edge) => edge.from === fromId && edge.to === toId);
  if (exists) {
    setStatus("Такая связь уже существует.");
    return;
  }

  state.edges.push({ id: crypto.randomUUID(), from: fromId, to: toId });
  saveState();
  setStatus("Стрелка создана.");
}

function toggleConnectMode() {
  connectMode = !connectMode;
  pendingConnectionFrom = null;
  connectButton.classList.toggle("is-active", connectMode);
  setStatus(
    connectMode
      ? "Режим связи включен. Выберите исходный блок, затем целевой."
      : "Режим связи выключен."
  );
}

function updateSelectedNode(mutator) {
  if (selected.kind !== "node") {
    return;
  }

  const node = getNode(selected.id);
  if (!node) {
    return;
  }

  mutator(node);
  saveState();
  render();
}

function getAnchorPoint(node, otherNode) {
  const dx = otherNode.x - node.x;
  const dy = otherNode.y - node.y;

  if (Math.abs(dx) > Math.abs(dy)) {
    return {
      x: node.x + Math.sign(dx || 1) * node.width / 2,
      y: node.y,
    };
  }

  return {
    x: node.x,
    y: node.y + Math.sign(dy || 1) * node.height / 2,
  };
}

function createSvgEl(tagName, attrs = {}) {
  const element = document.createElementNS(SVG_NS, tagName);
  Object.entries(attrs).forEach(([key, value]) => {
    element.setAttribute(key, String(value));
  });
  return element;
}

function createNodeShape(node) {
  const attrs = {
    class: "node-shape",
    fill: node.style.fill,
    stroke: node.style.stroke,
  };

  if (node.type === "topic" || node.type === "text") {
    return createSvgEl("rect", {
      ...attrs,
      x: -node.width / 2,
      y: -node.height / 2,
      rx: node.type === "topic" ? 24 : 14,
      ry: node.type === "topic" ? 24 : 14,
      width: node.width,
      height: node.height,
    });
  }

  if (node.type === "circle") {
    return createSvgEl("ellipse", {
      ...attrs,
      cx: 0,
      cy: 0,
      rx: node.width / 2,
      ry: node.height / 2,
    });
  }

  if (node.type === "diamond") {
    return createSvgEl("polygon", {
      ...attrs,
      points: [
        `0 ${-node.height / 2}`,
        `${node.width / 2} 0`,
        `0 ${node.height / 2}`,
        `${-node.width / 2} 0`,
      ].join(" "),
    });
  }

  if (node.type === "cloud") {
    const w = node.width;
    const h = node.height;
    const path = [
      `M ${-w * 0.34} ${h * 0.28}`,
      `C ${-w * 0.58} ${h * 0.28}, ${-w * 0.62} ${-h * 0.06}, ${-w * 0.42} ${-h * 0.12}`,
      `C ${-w * 0.46} ${-h * 0.38}, ${-w * 0.16} ${-h * 0.54}, ${w * 0.04} ${-h * 0.4}`,
      `C ${w * 0.18} ${-h * 0.6}, ${w * 0.54} ${-h * 0.44}, ${w * 0.46} ${-h * 0.12}`,
      `C ${w * 0.7} ${-h * 0.04}, ${w * 0.72} ${h * 0.26}, ${w * 0.46} ${h * 0.3}`,
      `C ${w * 0.38} ${h * 0.52}, ${-w * 0.08} ${h * 0.56}, ${-w * 0.18} ${h * 0.38}`,
      `C ${-w * 0.22} ${h * 0.5}, ${-w * 0.28} ${h * 0.44}, ${-w * 0.34} ${h * 0.28}`,
      "Z",
    ].join(" ");
    return createSvgEl("path", { ...attrs, d: path });
  }

  return createSvgEl("rect", {
    ...attrs,
    x: -node.width / 2,
    y: -node.height / 2,
    rx: 18,
    ry: 18,
    width: node.width,
    height: node.height,
  });
}

function wrapText(text, limit) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) {
    return [""];
  }

  const lines = [];
  let currentLine = words[0];

  for (let index = 1; index < words.length; index += 1) {
    const candidate = `${currentLine} ${words[index]}`;
    if (candidate.length <= limit) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = words[index];
    }
  }

  lines.push(currentLine);
  return lines.slice(0, 4);
}

function renderBackground() {
  backgroundLayer.innerHTML = "";
  if (!state.backgroundImage) {
    return;
  }

  const image = createSvgEl("image", {
    href: state.backgroundImage.dataUrl,
    x: state.backgroundImage.x,
    y: state.backgroundImage.y,
    width: state.backgroundImage.width,
    height: state.backgroundImage.height,
    preserveAspectRatio: "xMidYMid meet",
    class: "imported-png",
  });
  backgroundLayer.appendChild(image);
}

function renderEdges() {
  edgesLayer.innerHTML = "";
  state.edges.forEach((edge) => {
    const fromNode = getNode(edge.from);
    const toNode = getNode(edge.to);
    if (!fromNode || !toNode) {
      return;
    }

    const start = getAnchorPoint(fromNode, toNode);
    const end = getAnchorPoint(toNode, fromNode);
    const midX = (start.x + end.x) / 2;
    const curve = Math.abs(end.x - start.x) > Math.abs(end.y - start.y) ? 42 : 28;
    const d = `M ${start.x} ${start.y} C ${midX} ${start.y + curve}, ${midX} ${end.y - curve}, ${end.x} ${end.y}`;
    const path = createSvgEl("path", {
      d,
      class: `edge-line${selected.kind === "edge" && selected.id === edge.id ? " is-selected" : ""}`,
      "marker-end": "url(#arrowhead)",
    });

    path.addEventListener("click", (event) => {
      event.stopPropagation();
      setSelection("edge", edge.id);
      setStatus("Выбрана связь.");
    });

    edgesLayer.appendChild(path);
  });
}

function renderNodes() {
  nodesLayer.innerHTML = "";
  state.nodes.forEach((node) => {
    const group = createSvgEl("g", {
      transform: `translate(${node.x} ${node.y})`,
      class: `node-group${selected.kind === "node" && selected.id === node.id ? " is-selected" : ""}`,
      "data-node-id": node.id,
    });

    const shape = createNodeShape(node);
    group.appendChild(shape);

    const lineLimit = Math.max(8, Math.floor(node.width / 11));
    const lines = wrapText(node.text, lineLimit);
    const text = createSvgEl("text", {
      class: "node-label",
      fill: node.style.text,
      "font-size": node.style.fontSize,
      "font-weight": node.style.fontWeight,
      "font-family": "'Segoe UI', 'Trebuchet MS', sans-serif",
      x: 0,
      y: 0,
    });

    const lineHeight = node.style.fontSize * 1.2;
    const startOffset = -((lines.length - 1) * lineHeight) / 2;

    lines.forEach((line, index) => {
      const tspan = createSvgEl("tspan", {
        x: 0,
        dy: index === 0 ? startOffset : lineHeight,
      });
      tspan.textContent = line;
      text.appendChild(tspan);
    });
    group.appendChild(text);

    group.addEventListener("mousedown", (event) => {
      event.stopPropagation();

      if (connectMode) {
        handleConnectionSelection(node.id);
        return;
      }

      setSelection("node", node.id);
      const point = getCanvasPoint(event);
      dragState = {
        nodeId: node.id,
        offsetX: point.x - node.x,
        offsetY: point.y - node.y,
      };
    });

    group.addEventListener("click", (event) => {
      event.stopPropagation();
    });

    group.addEventListener("dblclick", (event) => {
      event.stopPropagation();
      setSelection("node", node.id);
      controls.nodeText.focus();
      controls.nodeText.select();
    });

    nodesLayer.appendChild(group);
  });
}

function render() {
  renderBackground();
  renderEdges();
  renderNodes();
}

function getCanvasPoint(event) {
  const point = canvas.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const transformed = point.matrixTransform(canvas.getScreenCTM().inverse());
  return { x: transformed.x, y: transformed.y };
}

function handleConnectionSelection(nodeId) {
  if (!pendingConnectionFrom) {
    pendingConnectionFrom = nodeId;
    setSelection("node", nodeId);
    setStatus("Исходный блок выбран. Теперь выберите блок назначения.");
    return;
  }

  createEdge(pendingConnectionFrom, nodeId);
  pendingConnectionFrom = null;
  connectMode = false;
  connectButton.classList.remove("is-active");
  setSelection("node", nodeId);
}

function handlePointerMove(event) {
  if (!dragState) {
    return;
  }

  const node = getNode(dragState.nodeId);
  if (!node) {
    dragState = null;
    return;
  }

  const point = getCanvasPoint(event);
  node.x = clamp(point.x - dragState.offsetX, node.width / 2, 1400 - node.width / 2);
  node.y = clamp(point.y - dragState.offsetY, node.height / 2, 900 - node.height / 2);
  render();
}

function handlePointerUp() {
  if (!dragState) {
    return;
  }

  dragState = null;
  saveState();
  setStatus("Позиция блока обновлена, связи сохранены.");
}

function exportToPng() {
  const serializer = new XMLSerializer();
  const clonedSvg = canvas.cloneNode(true);
  clonedSvg.setAttribute("xmlns", SVG_NS);
  const source = serializer.serializeToString(clonedSvg);
  const svgBlob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  const image = new Image();

  image.onload = () => {
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = 1400;
    exportCanvas.height = 900;
    const ctx = exportCanvas.getContext("2d");
    ctx.fillStyle = "#f4f6fb";
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    ctx.drawImage(image, 0, 0);
    URL.revokeObjectURL(url);

    const link = document.createElement("a");
    link.href = exportCanvas.toDataURL("image/png");
    link.download = "mind-map.png";
    link.click();
    setStatus("PNG экспортирован.");
  };

  image.onerror = () => {
    URL.revokeObjectURL(url);
    setStatus("Не удалось экспортировать PNG.");
  };

  image.src = url;
}

function importPng(file) {
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const preview = new Image();
    preview.onload = () => {
      const maxWidth = 1200;
      const maxHeight = 760;
      const ratio = Math.min(maxWidth / preview.width, maxHeight / preview.height, 1);
      state.backgroundImage = {
        dataUrl: reader.result,
        width: Math.round(preview.width * ratio),
        height: Math.round(preview.height * ratio),
        x: Math.round((1400 - preview.width * ratio) / 2),
        y: Math.round((900 - preview.height * ratio) / 2),
      };
      saveState();
      render();
      setStatus("PNG импортирован как подложка.");
    };
    preview.src = reader.result;
  };
  reader.readAsDataURL(file);
}

document.querySelectorAll("[data-node-type]").forEach((button) => {
  button.addEventListener("click", () => addNode(button.dataset.nodeType));
});

connectButton.addEventListener("click", toggleConnectMode);
exportButton.addEventListener("click", exportToPng);
deleteButton.addEventListener("click", removeSelection);

pngImportInput.addEventListener("change", (event) => {
  importPng(event.target.files[0]);
  event.target.value = "";
});

clearBackgroundButton.addEventListener("click", () => {
  state.backgroundImage = null;
  saveState();
  render();
  setStatus("PNG-подложка удалена.");
});

window.addEventListener("mousemove", handlePointerMove);
window.addEventListener("mouseup", handlePointerUp);
canvas.addEventListener("click", () => {
  if (!connectMode) {
    clearSelection();
    setStatus("Выделение снято.");
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Delete") {
    removeSelection();
  }
  if (event.key === "Escape" && connectMode) {
    connectMode = false;
    pendingConnectionFrom = null;
    connectButton.classList.remove("is-active");
    setStatus("Режим связи отменен.");
  }
});

controls.nodeText.addEventListener("input", (event) => {
  updateSelectedNode((node) => {
    node.text = event.target.value;
  });
});

controls.fontSize.addEventListener("input", (event) => {
  updateSelectedNode((node) => {
    node.style.fontSize = Number(event.target.value);
  });
});

controls.nodeWidth.addEventListener("input", (event) => {
  updateSelectedNode((node) => {
    node.width = Number(event.target.value);
    node.x = clamp(node.x, node.width / 2, 1400 - node.width / 2);
  });
});

controls.nodeHeight.addEventListener("input", (event) => {
  updateSelectedNode((node) => {
    node.height = Number(event.target.value);
    node.y = clamp(node.y, node.height / 2, 900 - node.height / 2);
  });
});

controls.fontWeight.addEventListener("change", (event) => {
  updateSelectedNode((node) => {
    node.style.fontWeight = Number(event.target.value);
  });
});

controls.fillColor.addEventListener("input", (event) => {
  updateSelectedNode((node) => {
    node.style.fill = event.target.value;
  });
});

controls.strokeColor.addEventListener("input", (event) => {
  updateSelectedNode((node) => {
    node.style.stroke = event.target.value;
  });
});

controls.textColor.addEventListener("input", (event) => {
  updateSelectedNode((node) => {
    node.style.text = event.target.value;
  });
});

syncControls();
render();
setStatus("Готово к редактированию.");
