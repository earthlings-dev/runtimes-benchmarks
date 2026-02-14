export interface DataProcessor {
  transform: (data: unknown) => unknown;
  validate: (data: unknown) => boolean;
  serialize: (data: unknown) => string;
}

export function processData(processor: DataProcessor, data: unknown): unknown {
  if (!processor.validate(data)) {
    throw new Error("Invalid data");
  }
  const transformed = processor.transform(data);
  return JSON.parse(processor.serialize(transformed));
}

export function createProcessor(
  options: Partial<DataProcessor> = {}
): DataProcessor {
  return {
    transform: options.transform ?? ((data) => data),
    validate: options.validate ?? (() => true),
    serialize: options.serialize ?? ((data) => JSON.stringify(data)),
  };
}

export type ProcessorPipeline = DataProcessor[];

export function chainProcessors(
  ...processors: ProcessorPipeline
): DataProcessor {
  return {
    transform: (data: unknown) =>
      processors.reduce((acc, p) => p.transform(acc), data),
    validate: (data: unknown) => processors.every((p) => p.validate(data)),
    serialize: (data: unknown) => {
      const last = processors[processors.length - 1];
      return last ? last.serialize(data) : JSON.stringify(data);
    },
  };
}
