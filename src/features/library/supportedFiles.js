export const isMarkdownFile = (name) => /\.(md|markdown|mdx)$/i.test(name)

export const isSupportedFile = (name) => isMarkdownFile(name) || /\.txt$/i.test(name)
