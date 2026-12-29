/** A single sound button on the board. */
export interface Sound {
  id: string;
  label: string;
  color: string;
}

/** A sound as stored in an exported/backup board file. */
export interface ExportedSound extends Sound {
  audioData?: string;
}

/** The JSON format produced by export and accepted by import. */
export interface BoardExport {
  version: number;
  title?: string;
  sounds: ExportedSound[];
}
