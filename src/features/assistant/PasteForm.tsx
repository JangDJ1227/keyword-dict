import { type ClipboardEvent, useState } from "react";

import { XIcon } from "@phosphor-icons/react";

import { Button } from "@/shared/components/ui/button";

import type { Paste } from "./answer-question";

const MAX_IMAGES = 12;
const MAX_CHARS = 19_000_000; // 도우미 한도(20MB) 안쪽

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });

interface Props {
  initial?: Paste; // 앞서 붙여 넣고 실패한 내용
  disabled: boolean;
  onSubmit: (paste: Paste) => void;
}

/** 사이트가 막았을 때 상세페이지의 글과 캡처를 대신 받는다. */
export const PasteForm = ({ initial, disabled, onSubmit }: Props) => {
  const [text, setText] = useState(initial?.text ?? "");
  const [images, setImages] = useState(initial?.images ?? []);
  const [problem, setProblem] = useState("");

  const add = async (files: File[]) => {
    try {
      const next = [...images, ...(await Promise.all(files.map(toBase64)))];
      if (next.length > MAX_IMAGES) return setProblem(`캡처는 ${MAX_IMAGES}장까지 넣을 수 있어요.`);
      if (next.reduce((sum, i) => sum + i.length, 0) > MAX_CHARS)
        return setProblem("캡처가 너무 커요. 모두 합쳐 14MB까지 넣을 수 있어요.");
      setImages(next);
      setProblem("");
    } catch {
      setProblem("이미지를 읽지 못했어요. 다른 파일로 해 주세요.");
    }
  };

  const onPaste = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files].filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) return; // 글은 입력칸이 그대로 받는다
    e.preventDefault();
    void add(files);
  };

  return (
    <form
      aria-label="상세페이지 붙여 넣기"
      className="flex max-w-[70ch] flex-col gap-3"
      onPaste={onPaste}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ text: text.trim(), images });
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span>
          상세페이지의 글을 붙여 넣거나, 이 칸을 누르고 Ctrl+V로 캡처를 넣어 주세요. 주소는 그대로 남아 있어요.
        </span>
        <textarea
          rows={4}
          maxLength={12_000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
        />
      </label>
      {images.length > 0 && (
        <ul aria-label="넣은 캡처" className="flex flex-wrap gap-2">
          {images.map((image, i) => (
            <li key={i} className="relative">
              <img
                src={`data:image/png;base64,${image}`}
                alt={`캡처 ${i + 1}`}
                className="size-20 rounded-md border object-cover"
              />
              <Button
                variant="outline"
                size="icon-xs"
                className="absolute top-1 right-1"
                aria-label={`캡처 ${i + 1} 빼기`}
                onClick={() => setImages(images.filter((_, j) => j !== i))}
                type="button"
              >
                <XIcon aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="outline">
          <label className="focus-within:ring-[3px] focus-within:ring-ring/50">
            캡처 파일 고르기
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                void add([...(e.target.files ?? [])]);
                e.target.value = ""; // 같은 파일을 다시 고를 수 있게
              }}
            />
          </label>
        </Button>
        <Button type="submit" disabled={disabled || (text.trim() === "" && images.length === 0)}>
          이 내용으로 계속
        </Button>
      </div>
    </form>
  );
};
