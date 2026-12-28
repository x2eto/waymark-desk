import MDEditor from '@uiw/react-md-editor';
import { getCommands, getExtraCommands } from '@uiw/react-md-editor/commands-cn';
import '@uiw/react-markdown-preview/markdown.css';
import { useTheme } from '@/app/providers/ThemeProvider';
import { cn } from '@/utils/cn';

const CN_COMMANDS = getCommands();
const CN_EXTRA_COMMANDS = getExtraCommands();

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  height?: number;
  preview?: 'live' | 'edit' | 'preview';
  placeholder?: string;
}

/** Markdown 编辑器：中文工具栏，自动跟随应用明暗主题（data-color-mode） */
export function MarkdownEditor({
  value,
  onChange,
  height = 240,
  preview = 'live',
  placeholder,
}: MarkdownEditorProps) {
  const { resolvedTheme } = useTheme();
  return (
    <div data-color-mode={resolvedTheme} className="overflow-hidden rounded-lg">
      <MDEditor
        value={value}
        onChange={(next) => onChange(next ?? '')}
        height={height}
        preview={preview}
        placeholder={placeholder}
        commands={CN_COMMANDS}
        extraCommands={CN_EXTRA_COMMANDS}
        visibleDragbar={false}
      />
    </div>
  );
}

interface MarkdownPreviewProps {
  source: string;
  className?: string;
}

/** 只读 Markdown 渲染（笔记展开查看） */
export function MarkdownPreview({ source, className }: MarkdownPreviewProps) {
  const { resolvedTheme } = useTheme();
  return (
    <div data-color-mode={resolvedTheme} className={cn('md-preview', className)}>
      <MDEditor.Markdown source={source} />
    </div>
  );
}
