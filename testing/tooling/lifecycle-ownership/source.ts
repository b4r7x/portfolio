import ts from "typescript";
import { expect } from "vitest";
import { moduleText } from "./module-source";

export function parsedSource(path: string): ts.SourceFile {
  return ts.createSourceFile(
    path,
    moduleText(path),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
}

export function functionText(path: string, name: string): string {
  const file = parsedSource(path);
  const declaration = file.statements.find(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) && statement.name?.text === name,
  );
  if (declaration === undefined) throw new Error(`Missing function ${name} in ${path}`);
  return normalized(declaration.getText(file));
}

export function typeAlias(path: string, name: string): ts.TypeAliasDeclaration {
  const declaration = parsedSource(path).statements.find(
    (statement): statement is ts.TypeAliasDeclaration =>
      ts.isTypeAliasDeclaration(statement) && statement.name.text === name,
  );
  if (declaration === undefined) throw new Error(`Missing type ${name} in ${path}`);
  return declaration;
}

export function typeLiteralMembers(node: ts.TypeNode): string[] {
  const file = node.getSourceFile();
  if (ts.isTypeLiteralNode(node)) {
    return node.members.map((member) => normalized(member.getText(file)));
  }
  if (ts.isIntersectionTypeNode(node)) {
    return node.types.flatMap((part) => typeLiteralMembers(part));
  }
  if (ts.isTypeReferenceNode(node)) {
    const refName = node.typeName.getText(file);
    const alias = file.statements.find(
      (statement): statement is ts.TypeAliasDeclaration =>
        ts.isTypeAliasDeclaration(statement) && statement.name.text === refName,
    );
    if (alias !== undefined) return typeLiteralMembers(alias.type);
  }
  throw new Error("Expected a type literal, intersection, or resolvable type reference.");
}

export function functionSignature(path: string, name: string): string {
  const file = parsedSource(path);
  const declaration = file.statements.find(
    (statement): statement is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(statement) && statement.name?.text === name,
  );
  if (declaration?.name === undefined) throw new Error(`Missing function ${name} in ${path}`);
  const exported = hasModifier(declaration, ts.SyntaxKind.ExportKeyword) ? "export " : "";
  const async = hasModifier(declaration, ts.SyntaxKind.AsyncKeyword) ? "async " : "";
  const parameters = declaration.parameters
    .map((parameter) => normalized(parameter.getText(file)))
    .join(", ");
  const returnType = normalized(declaration.type?.getText(file) ?? "unknown");
  return `${exported}${async}function ${name}(${parameters}): ${returnType}`;
}

export function expectOrdered(value: string, fragments: readonly string[]): void {
  let previous = -1;
  for (const fragment of fragments) {
    const position = value.indexOf(fragment);
    expect(position, `missing ordered fragment: ${fragment}`).toBeGreaterThan(previous);
    previous = position;
  }
}

export function declaredClass(path: string, name: string): ts.ClassDeclaration {
  const declaration = parsedSource(path).statements.find(
    (statement): statement is ts.ClassDeclaration =>
      ts.isClassDeclaration(statement) && statement.name?.text === name,
  );
  if (declaration === undefined) throw new Error(`Missing class ${name} in ${path}`);
  return declaration;
}

export function descendants(node: ts.Node): ts.Node[] {
  const nodes: ts.Node[] = [];
  const visit = (child: ts.Node): void => {
    nodes.push(child);
    child.forEachChild(visit);
  };
  node.forEachChild(visit);
  return nodes;
}

export function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node)
    && (ts.getModifiers(node)?.some((modifier) => modifier.kind === kind) ?? false);
}

export function normalized(value: string): string {
  return value.split(/\s+/u).filter((segment) => segment.length > 0).join(" ");
}

export function constructorSignature(declaration: ts.ClassDeclaration): string | null {
  const member = declaration.members.find(ts.isConstructorDeclaration);
  if (member === undefined) return null;
  const visibility = hasModifier(member, ts.SyntaxKind.PrivateKeyword)
    ? "private "
    : hasModifier(member, ts.SyntaxKind.ProtectedKeyword) ? "protected " : "";
  const parameters = member.parameters.map((parameter) => normalized(parameter.getText())).join(", ");
  return `${visibility}constructor(${parameters})`;
}

function methodSignature(member: ts.MethodDeclaration): string {
  const modifiers = [
    hasModifier(member, ts.SyntaxKind.PrivateKeyword) ? "private" : null,
    hasModifier(member, ts.SyntaxKind.ProtectedKeyword) ? "protected" : null,
    hasModifier(member, ts.SyntaxKind.StaticKeyword) ? "static" : null,
    hasModifier(member, ts.SyntaxKind.OverrideKeyword) ? "override" : null,
    hasModifier(member, ts.SyntaxKind.AsyncKeyword) ? "async" : null,
  ].filter((modifier) => modifier !== null).join(" ");
  const name = member.name.getText(member.getSourceFile());
  const parameters = member.parameters.map((parameter) => normalized(parameter.getText())).join(", ");
  const returnType = member.type?.getText(member.getSourceFile()) ?? "unknown";
  return `${modifiers === "" ? "" : `${modifiers} `}${name}(${parameters}): ${normalized(returnType)}`;
}

export function publicMethodSignatures(declaration: ts.ClassDeclaration): string[] {
  return declaration.members
    .filter(ts.isMethodDeclaration)
    .filter((member) =>
      !hasModifier(member, ts.SyntaxKind.PrivateKeyword)
      && !hasModifier(member, ts.SyntaxKind.ProtectedKeyword))
    .map(methodSignature);
}

export function publicNonMethodSignatures(declaration: ts.ClassDeclaration): string[] {
  return declaration.members
    .filter((member): member is ts.PropertyDeclaration | ts.GetAccessorDeclaration =>
      ts.isPropertyDeclaration(member) || ts.isGetAccessorDeclaration(member))
    .filter((member) =>
      !hasModifier(member, ts.SyntaxKind.PrivateKeyword)
      && !hasModifier(member, ts.SyntaxKind.ProtectedKeyword))
    .map((member) => {
      const file = member.getSourceFile();
      if (ts.isGetAccessorDeclaration(member)) {
        return `get ${member.name.getText(file)}(): ${normalized(member.type?.getText(file) ?? "unknown")}`;
      }
      const readonly = hasModifier(member, ts.SyntaxKind.ReadonlyKeyword) ? "readonly " : "";
      const type = member.type === undefined ? "" : `: ${normalized(member.type.getText(file))}`;
      return `${readonly}${member.name.getText(file)}${type}`;
    });
}

export function classMethodBody(path: string, className: string, methodName: string): string {
  const declaration = declaredClass(path, className);
  const method = declaration.members.find((member): member is ts.MethodDeclaration =>
    ts.isMethodDeclaration(member) && member.name.getText(declaration.getSourceFile()) === methodName,
  );
  if (method?.body === undefined) throw new Error(`Missing ${className}.${methodName} body in ${path}`);
  return normalized(method.body.getText(declaration.getSourceFile()));
}

export function disposeBodyContaining(path: string, marker: string): string {
  const file = parsedSource(path);
  const method = descendants(file).find((node): node is ts.MethodDeclaration =>
    ts.isMethodDeclaration(node)
    && node.name.getText(file) === "dispose"
    && node.body?.getText(file).includes(marker) === true,
  );
  if (method?.body === undefined) throw new Error(`Missing dispose owner for ${marker} in ${path}`);
  return normalized(method.body.getText(file));
}

export function occurrences(value: string, token: string): number {
  return value.split(token).length - 1;
}
