interface HeadTitleProps {
  title: string;
}

export function HeadTitle({ title }: HeadTitleProps) {
  document.title = title;
  return null;
}
