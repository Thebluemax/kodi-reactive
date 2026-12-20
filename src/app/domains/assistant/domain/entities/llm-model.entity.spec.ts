import { LlmModel, supportsThinking, supportsTools } from './llm-model.entity';

const model = (...capabilities: string[]): LlmModel => ({ name: 'm', capabilities });

describe('LlmModel', () => {
  it('supportsTools solo si declara «tools»', () => {
    expect(supportsTools(model('completion', 'tools', 'thinking'))).toBeTrue();
    expect(supportsTools(model('completion', 'insert'))).toBeFalse();
    expect(supportsTools(model())).toBeFalse();
  });

  it('supportsThinking solo si declara «thinking»', () => {
    expect(supportsThinking(model('completion', 'tools', 'thinking'))).toBeTrue();
    expect(supportsThinking(model('completion', 'tools'))).toBeFalse();
    expect(supportsThinking(model())).toBeFalse();
  });

  it('las capacidades de qwen2.5-coder: tools sí, thinking no', () => {
    const coder = model('completion', 'tools', 'insert');

    expect(supportsTools(coder)).toBeTrue();
    expect(supportsThinking(coder)).toBeFalse();
  });
});
