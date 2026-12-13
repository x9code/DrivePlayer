export function shuffled(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
        const pick = Math.floor(Math.random() * (index + 1));
        [result[index], result[pick]] = [result[pick], result[index]];
    }
    return result;
}
