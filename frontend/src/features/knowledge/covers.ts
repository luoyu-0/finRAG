export const KNOWLEDGE_COVERS = [
  { id: "midnight", label: "深蓝流光", src: "/knowledge-covers/midnight.webp" },
  { id: "jade", label: "青绿玻璃", src: "/knowledge-covers/jade.webp" },
  { id: "violet", label: "紫色流线", src: "/knowledge-covers/violet.webp" },
] as const;

export function coverSource(cover?: string | null): string {
  if (cover?.startsWith("data:image/jpeg;base64,")) {
    return cover;
  }
  return KNOWLEDGE_COVERS.find((preset) => preset.id === cover)?.src ?? KNOWLEDGE_COVERS[0].src;
}

export async function prepareCover(file: File): Promise<string> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12 * 1024 ** 2
  ) {
    throw new Error("请选择 12 MB 以内的 JPG、PNG 或 WebP 图片。");
  }

  const image = await createImageBitmap(file).catch(() => {
    throw new Error("无法读取这张图片，请选择其他图片。");
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 400;
    const context = canvas.getContext("2d");
    if (context === null) {
      throw new Error("当前浏览器无法处理封面图片。");
    }
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.fillStyle = "#1b3a6b";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      image,
      (canvas.width - width) / 2,
      (canvas.height - height) / 2,
      width,
      height,
    );
    for (const quality of [0.85, 0.7, 0.55, 0.4]) {
      const cover = canvas.toDataURL("image/jpeg", quality);
      if (cover.length <= 192_023) {
        return cover;
      }
    }
    throw new Error("图片压缩后仍然过大，请选择其他图片。");
  } finally {
    image.close();
  }
}
