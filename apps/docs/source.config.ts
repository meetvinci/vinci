import { remarkMdxMermaid } from 'fumadocs-core/mdx-plugins';
import { defineConfig } from 'fumadocs-mdx/config';
import { docsAlertRemark } from './src/services/docs/docs-alert.utils.ts';
import { docsBehaviorsRemark } from './src/services/docs/docs-behaviors.utils.ts';

// The guides are written for GitHub: its alert blocks, mermaid code blocks and a "New behaviors" list become the site's own components.
export default defineConfig({
  mdxOptions: {
    remarkPlugins: [docsAlertRemark, docsBehaviorsRemark, remarkMdxMermaid],
  },
});
