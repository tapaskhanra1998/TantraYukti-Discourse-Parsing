# TantraYukti Discourse Parsing (Tantra-Parser)

An interactive Sanskrit discourse parsing and annotation workbench combining **Rhetorical Structure Theory (RST)** tree construction with classical **TantraYukti** discourse relations.

**Developed by Tapas Khanra**

---

## How to Use (Quick Guide)

1. **Enter Sanskrit Input**  
   Paste untagged Sanskrit sentences into the **Tantra-Parser** editor, pick a sample passage, or upload a `.txt` file.

2. **Parse & Tag Automatically**  
   Click **Parse & Tag Discourse** to segment the passage into Elementary Discourse Units (EDUs / *vākyas*), assign TantraYukti tags, detect discourse markers, and build a Nucleus–Satellite (`N-S`, `S-N`, `N-N`) tree.

3. **Edit Tags, Spans & Tree Structure**  
   - Click any **EDU** or **Relation** node in the tree (or output table) to open the right-hand **Inspector**.
   - Click **Select / Add Tag** to reassign any of the 40 TantraYukti tags or create a custom tag.
   - Use **Split EDU**, **Add EDU**, **Remove EDU**, or **Nuclearity (`N-S` / `S-N` / `N-N`)** controls to refine segmentation and hierarchy.
   - When multiple top-level spans exist, click the link icon (`Link2`) on two adjacent spans to merge them with a chosen relation tag.

4. **Manage Tags in the Lexicon**  
   Open the **Tagset Lexicon** tab to browse definitions, etymology, discourse markers, and classical examples, edit existing entries, or add custom tags.

5. **Ask the AI Sanskrit Assistant**  
   Click the **AI Sanskrit Assistant** button in the top-right corner for word-by-word *padaccheda*, English translation, *sandhi* & *anvaya* analysis, TantraYukti explanations, or free-form Q&A.

6. **Export Graphs & Annotated Output**  
   - Download the discourse tree diagram as **SVG** or **PNG** directly from the **Tantra-Parser Tree** toolbar.
   - Export or copy structured annotations in **IKML** or **JSON** format.
