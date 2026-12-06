export interface DiscourseParseRequest {
  text: string;
}

export interface DiscourseParseStubResponse {
  status: 'not_implemented';
  message: string;
  inputLength: number;
}

/**
 * Migrated placeholder from parsing.py.
 * The original parsing.py file in tapaskhanra1998/TantraYukti-Discourse-Parsing
 * was empty (1 byte), so no parsing logic was present to port.
 */
export function parseDiscourse(input: DiscourseParseRequest): DiscourseParseStubResponse {
  return {
    status: 'not_implemented',
    message: 'Original parsing.py contained no implementation.',
    inputLength: input.text.length,
  };
}
