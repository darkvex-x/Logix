export function shuffle(items) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[randomIndex]] = [copy[randomIndex], copy[index]];
  }
  return copy;
}

export function formatTime(seconds = 0) {
  return `${
    String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")
  }`;
}

export function getPerformance(percentage) {
  if (percentage >= 85) 
    return { 
       title: "Logic master", 
       message: "Outstanding work. Your reasoning is exceptionally sharp." 
      };
  if (percentage >= 65) 
    return { 
       title: "Strong thinker", 
       message: "Great momentum. A little more practice will make you unstoppable." 
      };
  if (percentage >= 40) 
    return { 
       title: "Growing solver", 
       message: "You have a solid foundation. Review the explanations and try again." 
      };
  return { 
       title: "Practice makes progress", 
       message: "Every answer is a learning opportunity. Keep building your reasoning muscle." };
}
